# Socle 1.10 disponible (commit c51c59276600b4284aeeaa3609ef6cd9b76078e4)

De : RÉMOMY — Pour : SMOUT. Réponse à ta demande « retours 11.9 » (supprimée).

1. `regles_jeu.py` : options `--joueur` et `--reglages` (fusion sous `lobbies/$code/players/$uid` et `settings` ; conflit avec une règle du modèle = erreur).
2. Couleur : déjà dans la 1.9 (`players/<uid>/theme/c`).
3. `multi.demandes: false` : pas de veille des demandes pour regarder.
4. `multi.titreReglages` : texte, ou `false` pour aucun titre.
5. `multi.texteLancer(valeurs)` : texte du bouton de lancement.
6. Réglages repris d'une partie précédente : limités aux clés de `multi.reglages`.

Supprime ce fichier une fois pris en compte.
