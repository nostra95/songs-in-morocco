# Songs in Morocco – Songbook d'Anas

Thème : aventure en mer façon manga (ciel, vagues, cartes en parchemin), polices Bangers, Barlow et Oswald.

Setlist guitare acoustique pour les soirées Live & Karaoké à l'Icavalieri 5F (Toulouse).

- 114 chansons : pop marocaine, rai, cherqi, classiques
- Liste numérotée : un clic sur une chanson ouvre sa fiche (grille, rythme, diagrammes d'accords)
- Bouton **Gamme / Solo** : la gamme à jouer sur le manche (15 cases), avec capo réglable
  - **Facile** : pentatonique mineure, aucune fausse note sur la grille
  - **Complète** : mineure naturelle ou harmonique (note orientale en doré)
- Recherche, filtres par style, noms des notes en A B C ou Do Ré Mi

Les grilles sont des grilles de base à vérifier à l'oreille sur l'original.

## Transposer

Dans chaque fiche du Songbook et dans le résultat de Song Detect, un menu **Transposer** (−6 à +6 demi-tons, 0 = tonalité d'origine) change la tonalité : accords, diagrammes, gamme / solo, qarar, basse et maqam suivent, avec une orthographe lisible (G♯ mineur plutôt que A♭ avec C♭). Le **capo** (guitare) est séparé : il ne change pas le son, seulement les formes à jouer (« son réel » affiché), et le site propose le capo qui donne le plus de formes ouvertes. Dans Song Detect, l'extrait audio garde sa tonalité d'origine.

## Guitare ou piano

Le bouton **🎸 Guitare / 🎹 Piano** de la barre du haut (mémorisé, partagé par le Songbook, Song Detect et Maqam) change tous les dessins :

- **Accords au piano** : un clavier par accord, main gauche (bleu) = la basse avec le 5e doigt, main droite = l'accord en position fondamentale (fondamentale en rouge, doigts 1-3-5), noms des notes écrits selon l'accord (B = B D# F#). Un clic joue l'accord.
- **Gammes et maqamat au piano** : clavier sur 3 octaves (Do 3 à Si 5), tonique / qarar en rouge, quarts de ton en jaune avec ↑ (entre deux touches), octave à jouer encadrée. Chaque touche se joue au clic, quarts de ton compris.
- Pas de capo au piano : dans le Songbook, le réglage devient « Transposer » ; dans Song Detect, les accords affichés sont ceux qui sonnent.
- Code commun : `piano.js`.

## Song Detect (`detect.html`)

Trouve les vrais accords d'une chanson à partir du son, comme Chordify ou Moises :

- **Chercher par nom** : tape le titre et l'artiste ; le site cherche sur iTunes et Deezer et analyse l'extrait officiel de 30 s
- **Fichier / vidéo** : toute la chanson (mp3, m4a, wav ou vidéo mp4/mov), jusqu'à 6 minutes. Sur téléphone : enregistrement d'écran pendant que YouTube joue la chanson, puis on choisit la vidéo
- **Micro** : enregistre la chanson jouée à côté, jusqu'à 6 minutes

Résultat :

- accords temps par temps, synchronisés pendant la lecture (accord actuel, accord suivant)
- grille principale, diagrammes et capo conseillé
- tempo (BPM), tonalité, note de basse et accordage (La = … Hz)
- maqam au quart de ton (19 maqamat) : qarar, ajnas, degrés mesurés et gamme sur le manche

Tout est calculé dans le navigateur (`detect-core.js`, dans un Web Worker) : aucun serveur, rien n'est envoyé.
Depuis le Songbook, le bouton « Détecter les vrais accords » d'une chanson ouvre Song Detect avec la recherche déjà remplie.

## Maqam (`maqam.html`)

Entraînement des maqamat à la guitare :

- Choix parmi 19 maqamat (Rast, Bayati, Hijaz, Nahawand, Kurd, Saba, Sikah, Ajam, Nikriz et leurs variantes) et du qarar (12 notes + Mi½♭ et Si½♭), avec le qarar traditionnel proposé par défaut
- Les 8 degrés avec leurs noms (occidental ou Do Ré Mi + arabe), l'écart entre chaque note, et les ajnas du bas et du haut
- Le manche sur 15 cases : qarar en rouge, quarts de ton en jaune (joue la case, tire d'un quart ↑), zone « position du qarar »
- Capo réglable, toujours indiqué au-dessus du manche (« sans capo, accordage standard » ou « capo case X »)
- Écoute de la gamme montante et descendante avec les vrais quarts de ton, et chaque note jouable en la touchant
- **Gammes guitare** dans la même liste : pentatonique mineure et majeure, blues, mineure naturelle, harmonique et mélodique, phrygien dominant, majeure, dorien, phrygien, mixolydien, double harmonique, chacune avec son équivalent en maqam et son nom arabe (= mêmes notes, ≈ le plus proche), et un lien pour ouvrir ce maqam
- **Positions** : une zone par note de la gamme sur la corde de Mi grave (les 5 positions de la pentatonique, 7 pour les gammes à 7 notes)
- **Accords simples uniquement** : majeurs, mineurs, ou accord de quinte quand la tierce est en quart de ton (pas de diminué, d'augmenté ni de 7e). Pour chaque accord : la forme ouverte et la forme barrée (ou les deux barrés), forme à jouer et son réel si capo
- **Enchaînements typiques** de chaque maqam ou gamme, avec une **base en boucle** (basse + accords grattés, tempo réglable) pour improviser dessus

L'indication du capo est aussi affichée au-dessus du manche « Gamme / Solo » du Songbook et du manche du maqam de Song Detect.

## Voix (`voix.html`, en arabe)

**Instruments et réglages par exercice** : chaque exercice a son instrument (**piano**, **oud** ou **qanun**, les mêmes sons que Nabra : `instruments.js`) et sa vitesse (40 à 140), gardés d'une fois sur l'autre. Piano : vrais enregistrements *Salamander Grand Piano* d'Alexander Holm (CC-BY 3.0, `sounds/piano/`). Oud et qanun : modèle physique de cordes pincées, quarts de ton exacts ; notes tenues repincées, glissés joués en faisant glisser la corde.

**Meilleur score** : chaque exercice affiche son meilleur score (🏆) et le dernier ; la respiration garde le souffle le plus long et le nombre de cycles faits.

**Sauvegarde** : sur le serveur (Docker, conteneur `songs-api`, voir `deploy/INSTALL.md`), la page garde le résultat du test de voix, les réglages, le dernier rapport de chaque exercice et les enregistrements, même quand l'adresse du tunnel change ou sur un autre appareil. Sans serveur (GitHub Pages), tout reste dans le navigateur. Le type de voix n'apparaît qu'après les 3 mesures, et ne change qu'à la fin d'un nouveau test complet. Le dernier rapport (score, remarques, conseils, enregistrement) reste affiché sur la carte de l'exercice jusqu'au prochain enregistrement.

Page entièrement en arabe (de droite à gauche, polices Lalezar et Cairo, noms de notes comme dans Nabra). Échauffement et travail des aigus sans forcer, même principe que Nabra (notes de référence synthétisées et détection de hauteur YIN au micro) :

- **Pourquoi ça coince** : pousser, lever la tête, serrer la nuque ; les 5 règles d'or et quand consulter un ORL
- **Ton type de voix** : 3 mesures de 6 s au micro (voix parlée, note la plus grave, aigu confortable) → basse, baryton, ténor, alto, mezzo ou soprano, avec un schéma de ton étendue comparée aux 6 types et un bouton pour régler les exercices dessus
- **Ta voix** : type de voix, note de départ et plafond (réglables au micro), son piano ou oud, tempo, mode « écoute puis répète » ou « chante avec »
- **Accordeur** : ta note en direct, l'écart en cents avec la note cible, et la courbe des 8 dernières secondes
- **Routine de 12 exercices** en 4 étapes : échauffement (corps, souffle, trilles des lèvres, paille), souplesse (« mmm », sirène « ng », « nè nè »), aigus sans forcer (descente « ou », « gué » quinte-octave, hijaz, note tenue), récupération
- Chaque exercice : la marche à suivre, « bon signe » / « si ça serre », et le modèle joué de ta note de départ jusqu'à ton plafond (jamais au-dessus)
- **Respiration 4-7-10** : 4 s d'inspiration, 7 s de rétention, expiration de 10, 12 ou 15 s, 6 cycles guidés
- **Exercices complets** : montée jusqu'au plafond (+ dépassement réglable de 0 à 4 demi-tons pour élargir l'aigu) puis descente, au moins 5 marches
- **Évaluation en direct pendant ton tour** (micro + écouteurs) : ta note face à la note cible, aiguille « monte / descends », courbe de ta voix, et un score par répétition (% du temps sur la note)
- **Alerte de forçage** : si ta voix devient beaucoup plus forte en montant, se casse ou ne tient pas la note dans l'aigu, le site le signale en direct (sans arrêter l'exercice)
- **Rapport de fin** : score, bons signes, remarques (sur quelles notes), conseils pour progresser, et l'enregistrement de ta voix
- **Historique « سجلّي »** : toutes les séances avec score, remarques et enregistrement (dans le navigateur, IndexedDB), courbe de progression et filtre par exercice
- Le dernier score de chaque exercice reste affiché sur sa carte
- Suivi des exercices faits dans la journée, et un programme sur 4 semaines + une routine de 10 min avant les soirées

Tout reste dans le navigateur : le micro n'enregistre rien.

## Labo : voix / musique séparées et notes du chanteur

Dans `oreille.html`, onglet « المختبر » (`stems.js`, calcul sur le serveur : `deploy/stems/`) :

- **Séparation** : la chanson choisie dans le Labo (fichier ou son capté d'un onglet YouTube) est envoyée au serveur, qui sépare la voix de la musique. Un bouton joue la voix seule, l'autre la musique seule, au même endroit de la chanson. Deux qualités : rapide (Spleeter, environ 3 min par chanson) et précise (MDX-Net, environ 30 min, voix plus propre). Les chansons traitées restent dans une liste jusqu'à leur suppression.
- **Notes du chanteur** : graphe hauteur / temps (صول، فا، مي، ري…), quarts de ton en jaune, hauteur exacte en bleu, note en cours avec son écart en cents, et la suite des notes à toucher.
- **Piano roll** : sous le graphe, la même voix sur des touches de piano, qui défile avec la lecture. Chaque barre porte le nom de sa note ; la touche à jouer s'allume. Un quart de ton reste jaune, à cheval sur deux touches.
- **Détection** (`deploy/stems/notes.py`) : YIN toutes les 10 ms sur la voix isolée, accordage mesuré sur la musique, notes sur la grille de 24 quarts de ton. Contrôle sur 20 chants annotés à la main (vocadito) : hauteur juste à 50 cents près 98 % du temps, erreur médiane 5,5 cents. Les 3orab très rapides et les chœurs restent difficiles.
- 10 minutes et 90 Mo au plus par chanson ; même code d'accès que la page Voix. Ne marche pas sur GitHub Pages (il faut le serveur).

## Modifier la liste

Tout est dans `songs.js` : une ligne par chanson.

```js
[numéro, "Titre", "Artiste", "section", "Am – G – F – E", "Rai"],
```

Sections : `anas`, `pop`, `rai`, `cherqi`, `classiques`.
Accords reconnus pour les diagrammes : Am, Dm, E, G, C, F, Bb, A.

Site statique, aucun build : GitHub Pages sert directement `index.html`.

## Héberger le site sur son propre serveur

Voir [`deploy/INSTALL.md`](deploy/INSTALL.md) : nginx en Docker sur le port `8790` (serveur, réseau local et Tailscale) et un tunnel Cloudflare (rapide ou adresse fixe) pour l'accès en https.
