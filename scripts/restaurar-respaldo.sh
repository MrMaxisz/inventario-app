#!/usr/bin/env bash
# Abre un respaldo semanal y, si se pide, lo restaura en una base VACÍA.
#
# Uso (en Git Bash, desde la raíz del repo):
#   bash scripts/restaurar-respaldo.sh respaldo-inventario-AAAA-MM-DD.tar.gz.gpg
#       Solo descifra y verifica. Deja los .sql en una carpeta junto al archivo.
#
#   bash scripts/restaurar-respaldo.sh respaldo-inventario-AAAA-MM-DD.tar.gz.gpg --restaurar
#       Además restaura en la base cuya cadena de conexión se escribe al pedirla
#       (no se muestra ni queda en el historial). Debe ser un proyecto de Supabase
#       NUEVO y vacío: el script se niega si ya tiene la tabla de movimientos.
#
# Necesita: gpg (viene con Git para Windows) y Docker (para psql 17).
# La frase de cifrado se pide en pantalla; es la de RESPALDO_CLAVE. Para usarlo sin
# preguntas se pueden poner las variables de entorno RESPALDO_CLAVE y RESTAURAR_DB_URL.
set -euo pipefail

archivo="${1:-}"
modo="${2:-}"
if [ -z "$archivo" ] || [ ! -f "$archivo" ]; then
  echo "Uso: bash scripts/restaurar-respaldo.sh <respaldo.tar.gz.gpg> [--restaurar]" >&2
  exit 1
fi
if [ -n "$modo" ] && [ "$modo" != "--restaurar" ]; then
  echo "Opción desconocida: $modo (la única es --restaurar)" >&2
  exit 1
fi

destino_dir="${archivo%.tar.gz.gpg}"
if [ -e "$destino_dir" ]; then
  echo "Ya existe la carpeta $destino_dir. Bórrala o muévela antes de continuar." >&2
  exit 1
fi
mkdir -p "$destino_dir"

empaquetado="$destino_dir/respaldo.tar.gz"
if [ -n "${RESPALDO_CLAVE:-}" ]; then
  echo "== Descifrar"
  ok=0; gpg --batch --pinentry-mode loopback --passphrase-fd 3 --decrypt -o "$empaquetado" "$archivo" 3<<<"$RESPALDO_CLAVE" 2>/dev/null || ok=$?
else
  echo "== Descifrar (escribe la frase de RESPALDO_CLAVE)"
  ok=0; gpg --decrypt -o "$empaquetado" "$archivo" || ok=$?
fi
if [ "$ok" -ne 0 ]; then
  echo "No se pudo abrir: la frase no es la correcta o el archivo está dañado." >&2
  rmdir "$destino_dir" 2>/dev/null || true
  exit 1
fi
tar -xzf "$empaquetado" -C "$destino_dir"
rm "$empaquetado"

echo "== Verificar"
(cd "$destino_dir" && sha256sum -c SHA256SUMS)
cat "$destino_dir/INFO.txt"

if [ "$modo" != "--restaurar" ]; then
  echo
  echo "Listo: los archivos están en $destino_dir"
  echo "Contienen datos personales y contraseñas cifradas de los usuarios: bórralos cuando termines."
  exit 0
fi

command -v docker >/dev/null || { echo "Falta Docker para correr psql." >&2; exit 1; }

DESTINO="${RESTAURAR_DB_URL:-}"
if [ -z "$DESTINO" ]; then
  echo
  read -r -s -p "Cadena de conexión de la base DESTINO (postgresql://...): " DESTINO
  echo
fi
case "$DESTINO" in
  postgresql://*|postgres://*) ;;
  *) echo "La cadena debe empezar con postgresql://" >&2; exit 1 ;;
esac

# La cadena va como variable de entorno, no como argumento (no aparece en la lista de procesos).
export DESTINO
psql_docker() {
  MSYS_NO_PATHCONV=1 docker run --rm -i -e DESTINO -e PGCONNECT_TIMEOUT=20 postgres:17-alpine     sh -c 'exec psql "$DESTINO" -v ON_ERROR_STOP=1 -q "$@"' psql "$@"
}

echo "== Revisar que la base destino esté vacía"
ya=$(psql_docker -tAc "select to_regclass('public.movimientos') is not null" </dev/null)
if [ "$ya" = "t" ]; then
  echo "La base destino ya tiene la tabla de movimientos. Por seguridad no se restaura encima." >&2
  echo "Usa un proyecto de Supabase nuevo y vacío." >&2
  exit 1
fi

echo
echo "Se va a restaurar el respaldo en esa base."
read -r -p "Escribe RESTAURAR para continuar: " confirmacion
[ "$confirmacion" = "RESTAURAR" ] || { echo "Cancelado."; exit 1; }

echo "== Esquema"
psql_docker < "$destino_dir/esquema.sql"
echo "== Datos (usuarios, proyectos, movimientos...)"
psql_docker < "$destino_dir/datos.sql"

echo "== Conteos en la base restaurada"
psql_docker -tAc "select 'usuarios: ' || count(*) from auth.users
                  union all select 'proyectos: ' || count(*) from public.proyectos
                  union all select 'movimientos: ' || count(*) from public.movimientos
                  union all select 'herramientas: ' || count(*) from public.herramientas" </dev/null

echo
echo "Restaurado. Siguientes pasos en docs/12-respaldos.md:"
echo "  1. Marcar las migraciones como aplicadas (supabase migration repair)."
echo "  2. Subir las fotos de comprobantes si tienes su respaldo."
echo "  3. Apuntar la app (VITE_SUPABASE_URL y la clave pública) al proyecto nuevo."
echo "Borra la carpeta $destino_dir cuando termines: tiene datos personales."
