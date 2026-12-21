#!/usr/bin/env bash
# Met le site à jour depuis GitHub (aucun redémarrage nécessaire)
set -euo pipefail
cd "$(dirname "$0")/.."
git pull --ff-only
echo "Site à jour : $(git log -1 --format='%h %s')"
# Relance la sauvegarde (api.py) et recharge nginx, sans toucher au tunnel (l'adresse ne change pas)
cd deploy
mkdir -p "${SONGS_DATA:-../../songs-data}"
docker compose up -d api >/dev/null
# Séparation voix / musique du Labo (la première construction télécharge environ 400 Mo)
docker compose up -d --build stems >/dev/null
docker compose restart api >/dev/null
# redémarrer songs-web relit nginx.conf (un simple reload garde l'ancien fichier après un git pull)
docker restart songs-web >/dev/null && echo "Sauvegarde Voix : OK"
