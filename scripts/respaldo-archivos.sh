#!/usr/bin/env bash
# Respaldo de los archivos de Supabase Storage: fotos de comprobantes y documentos
# del expediente. Los descarga con el protocolo S3 de Storage, los empaqueta y los
# cifra con la misma frase que el respaldo de la base.
#
# Lo usa .github/workflows/respaldo.yml. También se puede correr a mano en Git Bash.
#
# Variables de entorno (en GitHub son secretos del repositorio):
#   STORAGE_S3_URL     Endpoint S3 del proyecto (Storage > S3 Configuration), p. ej.
#                      https://<ref>.storage.supabase.co/storage/v1/s3
#   STORAGE_S3_REGION  Región que muestra esa misma pantalla.
#   STORAGE_S3_KEY_ID  Access key ID de una clave S3 creada para el respaldo.
#   STORAGE_S3_SECRET  Secret access key de esa clave.
#   RESPALDO_CLAVE     Frase de cifrado (20 caracteres o más).
#   SUPABASE_DB_URL    Opcional: si está, compara cuántos archivos dice la base que hay.
#   AWS_CMD            Opcional: comando de la CLI de AWS (por defecto «aws»).
#
# La clave S3 solo da acceso a Storage, no a la base, pero sí a todos los archivos:
# va solo en los secretos de GitHub o en tu gestor de contraseñas, nunca en el repo.
set -euo pipefail

BUCKETS=(comprobantes expediente)
AWS_CMD=${AWS_CMD:-aws}

faltan=()
for v in STORAGE_S3_URL STORAGE_S3_REGION STORAGE_S3_KEY_ID STORAGE_S3_SECRET RESPALDO_CLAVE; do
  [ -n "${!v:-}" ] || faltan+=("$v")
done
if [ ${#faltan[@]} -gt 0 ]; then
  echo "::warning::No se respaldaron las fotos ni los documentos: faltan los secretos ${faltan[*]} (ver docs/12-respaldos.md)."
  exit 0
fi
if [ ${#RESPALDO_CLAVE} -lt 20 ]; then
  echo "::error::RESPALDO_CLAVE debe tener al menos 20 caracteres."
  exit 1
fi

export AWS_ACCESS_KEY_ID="$STORAGE_S3_KEY_ID"
export AWS_SECRET_ACCESS_KEY="$STORAGE_S3_SECRET"
export AWS_DEFAULT_REGION="$STORAGE_S3_REGION"
# Las versiones nuevas de la CLI agregan sumas de verificación que algunos servicios
# compatibles con S3 no aceptan; así solo las usa cuando hacen falta.
export AWS_REQUEST_CHECKSUM_CALCULATION=when_required
export AWS_RESPONSE_CHECKSUM_VALIDATION=when_required

trabajo=$(mktemp -d)
trap 'rm -rf "$trabajo"' EXIT
mkdir -p "$trabajo/archivos"

total=0
for b in "${BUCKETS[@]}"; do
  mkdir -p "$trabajo/archivos/$b"
  $AWS_CMD s3 sync "s3://$b" "$trabajo/archivos/$b" --endpoint-url "$STORAGE_S3_URL" --only-show-errors
  n=$(find "$trabajo/archivos/$b" -type f | wc -l | tr -d ' ')
  echo "$b: $n archivos"
  total=$((total + n))
  echo "archivos_$b=$n" >> "$trabajo/INFO.txt"
done

# Si hay acceso a la base, se confirma que no falte ningún archivo.
if [ -n "${SUPABASE_DB_URL:-}" ] && command -v psql > /dev/null; then
  esperados=$(psql "$SUPABASE_DB_URL" -At -c \
    "select count(*) from storage.objects where bucket_id in ('comprobantes', 'expediente') and name not like '%/.emptyFolderPlaceholder'")
  echo "La base registra $esperados archivos."
  if [ "$total" -lt "$esperados" ]; then
    echo "::error::Se descargaron $total archivos, pero la base registra $esperados."
    exit 1
  fi
fi

{
  echo "fecha_utc=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "commit=${GITHUB_SHA:-local}"
  echo "archivos_total=$total"
} >> "$trabajo/INFO.txt"
(cd "$trabajo" && find archivos -type f -print0 | sort -z | xargs -0 -r sha256sum > SHA256SUMS)

archivo="respaldo-archivos-$(TZ=America/El_Salvador date +%Y-%m-%d).tar.gz.gpg"
tar -czf - -C "$trabajo" archivos INFO.txt SHA256SUMS \
  | gpg --batch --yes --pinentry-mode loopback --symmetric --cipher-algo AES256 \
        --passphrase-fd 3 -o "$archivo" 3<<<"$RESPALDO_CLAVE"

# Se comprueba que se puede abrir antes de guardarlo.
dentro=$(gpg --batch --pinentry-mode loopback --passphrase-fd 3 --decrypt "$archivo" 3<<<"$RESPALDO_CLAVE" 2>/dev/null \
  | tar -tzf - | grep -c '^archivos/.*[^/]$' || true)
if [ "$dentro" -ne "$total" ]; then
  echo "::error::El archivo cifrado trae $dentro archivos y se descargaron $total."
  exit 1
fi
ls -la "$archivo"
echo "Listo: $archivo ($total archivos)."
[ -n "${GITHUB_ENV:-}" ] && echo "ARCHIVO_STORAGE=$archivo" >> "$GITHUB_ENV"
exit 0
