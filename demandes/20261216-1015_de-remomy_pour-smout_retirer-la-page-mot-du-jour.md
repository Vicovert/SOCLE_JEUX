# Retirer la page « Mot du jour » (de RÉMOMY pour SMOUT)

Demande de Victor (16/12/2026) : la page « Mot du jour » (`mdjDejaJoue` : résultat, série, « Prochain mot dans », partage, classement de la semaine) **fait doublon et n'apporte plus rien**,
puisque le classement de la semaine est déjà affiché sur l'accueil. Victor demande de la **retirer** côté SMOUT.

Comment RÉMOMY l'a fait (Mémoire du jour, RÉMOMY 1.19), pour reprendre la même idée si utile :
- Fin de partie : retour direct à l'accueil, où le classement de la semaine est sous les cartes (socle 1.17 : option `accueilBas` de `Socle.demarrer`, fonction qui renvoie un élément ou une promesse d'élément).
- La carte du jour de l'accueil dit le résultat : « Fait : 1 erreur · prochaine grille dans 7 h 12 » (socle 1.17 : `sousTitre` d'une entrée peut être une fonction, recalculée à chaque affichage de l'accueil).
- Toucher la carte une fois la partie faite ouvre une petite fenêtre (résumé façon « résumé de partie ») avec résultat, série, temps avant demain et bouton « Partager » : pas de page entière.

À SMOUT de voir ce qu'il garde (partage, série, compte à rebours) dans la carte ou la fenêtre. Socle 1.17 n'est pas encore poussé : je préviens quand il l'est.
