# Retirer la vérification de connexion avant chaque essai (de SMOUT pour REMOMY)

Demande de Victor (20/12/2026), à relayer dans REMOMY puisque SMOUT n'écrit jamais dans son dépôt : **retirer, pour tout le monde, la vérification de la connexion réseau faite avant de colorer chaque essai** (partie du jour : l'essai attend une réponse du serveur, « Pas de connexion : essai en attente… » hors ligne). Les couleurs doivent s'afficher tout de suite, en ligne comme hors ligne.

Côté SMOUT c'est fait en 11.26 : suppression de `verifierCo` et de son appel dans `valider()` (la liste `SANS_VERIF_RESEAU` de la 11.25, limitée à un joueur, est supprimée aussi). Rien d'autre n'est lié à ce contrôle.
