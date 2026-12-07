#!/usr/bin/env bash
# Affiche l'adresse du tunnel rapide
docker logs songs-tunnel 2>&1 | grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' | tail -1
