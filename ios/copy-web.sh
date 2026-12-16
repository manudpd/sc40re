#!/usr/bin/env bash
# Copia la web al bundle de la app iOS. Ejecutar desde la raíz del repo: bash ios/copy-web.sh
# sw.js no se copia: la app nativa no usa service worker.
set -euo pipefail

dest=ios/SC40RE/www
sources="index.html manifest.webmanifest css js fonts icons"

for src in $sources; do
  if [ ! -e "$src" ]; then
    echo "copy-web: falta '$src'. Ejecuta el script desde la raíz del repo." >&2
    exit 1
  fi
done

rm -rf "$dest"
mkdir -p "$dest"
cp -R $sources "$dest/"
echo "copy-web: web copiada en $dest"
