# Installer le site sur anashome (Ubuntu + Docker) avec un tunnel Cloudflare

Le site est statique : nginx le sert sur le port `8790` (toutes les interfaces : le serveur, le réseau local
et Tailscale), et cloudflared le rend accessible en **https**
(obligatoire pour le micro). Les enregistrements de la page Voix restent dans le navigateur de chaque appareil :
rien n'est stocké sur le serveur.

## 1. Récupérer le site

```bash
mkdir -p ~/applications && cd ~/applications
git clone https://github.com/nostra95/songs-in-morocco.git
cd songs-in-morocco/deploy
```

## 2a. Lancer avec un tunnel rapide (le plus simple)

```bash
docker compose --profile quick up -d
sleep 8 && ./url.sh
```

`./url.sh` affiche l'adresse `https://xxxx.trycloudflare.com`. Elle change si le conteneur `songs-tunnel`
redémarre (reboot du serveur par exemple) : relance `./url.sh` pour la retrouver.

## 2b. Ou avec une adresse fixe (si tu as un domaine sur Cloudflare)

1. Cloudflare → **Zero Trust** → **Networks** → **Tunnels** → **Create a tunnel** → **Cloudflared** → nom : `songs`.
2. Copie le jeton affiché (la longue chaîne après `--token`).
3. Onglet **Public Hostname** : sous-domaine `songs`, ton domaine, **Service** `HTTP` → `web:80`.
4. Sur le serveur :

```bash
echo "TUNNEL_TOKEN=colle-ton-jeton-ici" > .env
chmod 600 .env
docker compose --profile fixe up -d
```

Le site est alors sur `https://songs.ton-domaine`, même après un redémarrage.

## 3. Vérifier

```bash
docker ps --filter name=songs
curl -sI http://127.0.0.1:8790 | head -1        # doit afficher HTTP/1.1 200 OK
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:8790/.git/config   # doit afficher 404
curl -sI http://$(tailscale ip -4):8790 | head -1   # via Tailscale : doit aussi afficher 200 OK
```

Depuis un autre appareil du réseau Tailscale, le site s'ouvre sur `http://<IP Tailscale du serveur>:8790`
(adresse donnée par `tailscale ip -4`).

En http, le navigateur bloque le micro et la capture du son d'un onglet (Labo, Voix). Pour avoir le site en
**https sur Tailscale** (certificat valide, réservé aux appareils du tailnet), une seule fois sur le serveur :

```bash
sudo tailscale serve --bg --https=8443 http://127.0.0.1:8790
```

Le site s'ouvre alors sur `https://anashome.tail8ccbbf.ts.net:8443` (le port 443 sert déjà une autre appli).

## 4. Mettre à jour après une modification sur GitHub

```bash
~/applications/songs-in-morocco/deploy/update.sh
```

Pas besoin de redémarrer : nginx sert directement les fichiers du dossier.

## 5. Arrêter / supprimer

```bash
cd ~/applications/songs-in-morocco/deploy
docker compose --profile quick --profile fixe down
```

## Notes

- Le port `8790` est ouvert sur toutes les interfaces du serveur : le serveur lui-même, le réseau local et
  Tailscale (Docker publie le port sans passer par ufw). Pour le réserver de nouveau au serveur seul, remplace
  `"8790:80"` par `"127.0.0.1:8790:80"` dans `docker-compose.yml`. S'il est déjà pris, change `8790`
  (la partie avant `:80`).
- Le tunnel rapide donne une adresse publique : n'importe qui ayant le lien peut ouvrir le site. Il n'y a
  rien de privé dessus (tes enregistrements restent dans ton navigateur), mais ne publie pas le lien si tu
  ne veux pas qu'il circule.
- Le jeton du tunnel fixe est un secret : il reste dans `.env` (ignoré par Git), ne le partage pas.

## Sauvegarde de la page Voix

Le conteneur `songs-api` garde les réglages de voix, le résultat du test de voix, les rapports d'exercice et les enregistrements dans `~/applications/songs-data` (hors du dépôt Git). Ils restent quand l'adresse du tunnel change, et se retrouvent sur tous tes appareils.

```bash
mkdir -p ~/applications/songs-data
cd ~/applications/songs-in-morocco/deploy && docker compose up -d api && docker restart songs-web
```

Sauvegarde de ces données : copie le dossier `~/applications/songs-data`. Attention : toute personne qui a l'adresse du site peut voir ces données et écouter les enregistrements.
Sur GitHub Pages (sans serveur), la page Voix garde tout dans le navigateur, comme avant.

## Séparation voix / musique (Labo)

Le conteneur `songs-stems` traite les chansons une par une. Il n'a pas accès au réseau et lit / écrit seulement dans `songs-data/stems`.

```bash
cd ~/applications/songs-in-morocco/deploy
docker compose up -d --build stems      # la première fois : télécharge environ 400 Mo, 1,2 Go sur le disque
docker compose restart api && docker restart songs-web
docker logs songs-stems                 # durée de chaque traitement
```

Compte environ 10 Mo par chanson gardée. L'API refuse les envois quand il reste moins de 2 Go sur le disque.
