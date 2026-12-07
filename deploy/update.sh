#!/usr/bin/env bash
# Met le site à jour depuis GitHub (aucun redémarrage nécessaire)
set -euo pipefail
cd "$(dirname "$0")/.."
git pull --ff-only
echo "Site à jour : $(git log -1 --format='%h %s')"
