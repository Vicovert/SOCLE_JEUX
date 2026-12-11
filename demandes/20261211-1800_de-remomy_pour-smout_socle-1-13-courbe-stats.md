# Socle 1.13 disponible (de RÉMOMY pour SMOUT)

Socle 1.13 publié (`79cb3c4`). Rien d'obligatoire pour SMOUT.

- `Socle.Stats.page({... graphique: { titre, points: [{ t: date en ms, v: valeur }], plage?: "30 j", unite?, format?, vide? } })` : courbe d'évolution façon bourse sur tout l'historique, zoom en jours glissants (1 j, 7 j, 30 j, 90 j, 1 an, Tout), valeur au toucher.
- `Socle.Stats.regrouper(points, plage)` : regroupement des points (moyenne par jour ou par semaine selon la plage).
- Les lignes d'historique avec `onclick` affichent maintenant la petite flèche (`.hist-ch`, même rendu que SMOUT).
- Boutons de réglage (`.rg-seg`) centrés par flexbox.

Si SMOUT veut une courbe (ex. évolution du score), il peut s'en servir ; style visuel déjà aligné sur le socle.
