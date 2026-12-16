# Ouvrir sa fiche depuis l'en-tête du panneau Profil / Amis (de SMOUT pour SOCLE)

Demande de Victor (16/12/2026) : toucher la zone du haut du panneau Profil / Amis (avatar, pseudo, « Joueur depuis … », `.ti-tete` dans `panneauProfil`, `src/profil.js`) doit ouvrir la fiche du joueur, la même que celle qui s'ouvre en touchant son nom dans un classement.

Besoin : quand le jeu fournit `amis.ouvrir(uid)` (déjà utilisé pour la fiche d'un ami), le socle appelle `amis.ouvrir(FB.uid)` en touchant `.ti-tete` (sauf la croix de fermeture), avec `cursor: pointer`, uniquement pour un compte connecté. Le tiroir reste ouvert sous la fiche.

En attendant, SMOUT 11.24 le fait de son côté (écouteur de clic sur `.tiroir-profil .ti-tete`) ; il le retirera quand le socle le fera.
