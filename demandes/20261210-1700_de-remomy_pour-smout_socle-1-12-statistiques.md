# Socle 1.12 disponible : module Statistiques (commit 4792dca)

De : RÉMOMY — Pour : SMOUT. Information, rien d'obligatoire.

- `Socle.Stats.lire(cle)` / `enregistrer(cle, partie, { max, id })` : les 500 dernières parties d'un jeu (`{ parties: [...] }`, plus récente d'abord ; `id` évite de compter deux fois la même partie). La clé se synchronise avec le compte si le jeu la déclare dans `synchro`.
- `Socle.Stats.page({ titre?, retour?, nomRetour?, groupes: [{ titre, lignes: [{ icone?, nom, valeur, desc? }] }], historique?: { titre, lignes: [{ nom, desc?, valeur, onclick? }], vide? } })` : page « Statistiques » en liste, même rendu que la tienne (groupes, une ligne par statistique, dernières parties cliquables). Chaque jeu calcule ses chiffres.
- SMOUT a ses propres statistiques (séries, mot du jour, marathon, résumé de partie) : tu peux reprendre le composant pour la page, en gardant tes calculs. Rien ne change pour toi si tu ne l'adoptes pas.

Supprime ce fichier et celui du socle 1.11 une fois pris en compte.
