#!/usr/bin/env bash
# Abre un respaldo de fotos y documentos (respaldo-archivos-AAAA-MM-DD.tar.gz.gpg),
# verifica sus sumas y, con --subir, los vuelve a subir a Storage por S3.
#
#   bash scripts/restaurar-archivos.sh respaldo-archivos-2026-12-20.tar.gz.gpg
#   bash scripts/restaurar-archivos.sh respaldo-archivos-2026-12-20.tar.gz.gpg --subir
#
# Para --subir hacen falta STORAGE_S3_URL, STORAGE_S3_REGION, STORAGE_S3_KEY_ID y
# STORAGE_S3_SECRET del proyecto de destino (ver docs/12-respaldos.md). No borra nada
# en Storage: solo sube lo que falte o haya cambiado.
set -euo pipefail

archivo=${1:?Indica el archivo .tar.gz.gpg}
subir=${2:-}
AWS_CMD=${AWS_CMD:-aws}
[ -f "$archivo" ] || { echo "No existe $archivo"; exit 1; }

destino="${archivo%.tar.gz.gpg}"
[ -e "$destino" ] && { echo "Ya existe la carpeta $destino. Bórrala o muévela primero."; exit 1; }

if [ -z "${RESPALDO_CLAVE:-}" ]; then
  read -r -s -p "Frase de cifrado: " RESPALDO_CLAVE; echo
fi
mkdir -p "$destino"
if ! gpg --batch --pinentry-mode loopback --passphrase-fd 3 --decrypt "$archivo" 3<<<"$RESPALDO_CLAVE" 2>/dev/null \
    | tar -xzf - -C "$destino"; then
  rm -rf "$destino"
  echo "No se pudo abrir: la frase no es la correcta o el archivo está dañado."
  exit 1
fi
(cd "$destino" && sha256sum --quiet -c SHA256SUMS) || { echo "Las sumas no coinciden: el respaldo está incompleto."; exit 1; }
cat "$destino/INFO.txt"
echo "Archivos verificados en $destino/archivos."

if [ "$subir" != "--subir" ]; then
  echo "Para subirlos a Storage, repite con --subir. Borra la carpeta cuando termines."
  exit 0
fi

for v in STORAGE_S3_URL STORAGE_S3_REGION STORAGE_S3_KEY_ID STORAGE_S3_SECRET; do
  [ -n "${!v:-}" ] || { echo "Falta la variable $v."; exit 1; }
done
export AWS_ACCESS_KEY_ID="$STORAGE_S3_KEY_ID"
export AWS_SECRET_ACCESS_KEY="$STORAGE_S3_SECRET"
export AWS_DEFAULT_REGION="$STORAGE_S3_REGION"
export AWS_REQUEST_CHECKSUM_CALCULATION=when_required
export AWS_RESPONSE_CHECKSUM_VALIDATION=when_required

for dir in "$destino"/archivos/*/; do
  b=$(basename "$dir")
  echo "Subiendo $b..."
  $AWS_CMD s3 sync "$dir" "s3://$b" --endpoint-url "$STORAGE_S3_URL" --only-show-errors
done
echo "Listo. Borra la carpeta $destino cuando termines."
