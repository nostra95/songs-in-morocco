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

## Modifier la liste

Tout est dans `songs.js` : une ligne par chanson.

```js
[numéro, "Titre", "Artiste", "section", "Am – G – F – E", "Rai"],
```

Sections : `anas`, `pop`, `rai`, `cherqi`, `classiques`.
Accords reconnus pour les diagrammes : Am, Dm, E, G, C, F, Bb, A.

Site statique, aucun build : GitHub Pages sert directement `index.html`.
