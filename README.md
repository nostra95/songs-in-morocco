# Songs in Morocco – Songbook d'Anas

Setlist guitare acoustique pour les soirées Live & Karaoké à l'Icavalieri 5F (Toulouse).

- 114 chansons : pop marocaine, rai, cherqi, classiques
- Liste numérotée : un clic sur une chanson ouvre sa fiche (grille, rythme, diagrammes d'accords)
- Bouton **Gamme / Solo** : la gamme à jouer sur le manche (15 cases), avec capo réglable
  - **Facile** : pentatonique mineure, aucune fausse note sur la grille
  - **Complète** : mineure naturelle ou harmonique (note orientale en doré)
- Recherche, filtres par style, noms des notes en A B C ou Do Ré Mi

Les grilles sont des grilles de base à vérifier à l'oreille sur l'original.

## Modifier la liste

Tout est dans `songs.js` : une ligne par chanson.

```js
[numéro, "Titre", "Artiste", "section", "Am – G – F – E", "Rai"],
```

Sections : `anas`, `pop`, `rai`, `cherqi`, `classiques`.
Accords reconnus pour les diagrammes : Am, Dm, E, G, C, F, Bb, A.

Site statique, aucun build : GitHub Pages sert directement `index.html`.
