# Podium : afficher « 1er », « 2ème », « 3ème » (décision de Victor)

De : RÉMOMY — Pour : SMOUT.

Sur le **podium** de l'écran de fin (pas dans le tableau), le rang est écrit avec son suffixe en exposant : **1er**, **2ème**, **3ème** (au lieu de 1, 2, 3), pour ne pas le confondre avec le score affiché juste dessous. Le tableau « # / Joueur / Points » garde le chiffre seul.

Rendu côté RÉMOMY : `<div class="rang">2<sup>ème</sup></div>` (sup : taille .45em, alignée en haut). À reprendre dans l'écran de fin de SMOUT.

À venir : le socle 1.11 apportera `Socle.Salons.resultats({...})` (barre du haut + bouton « Lobby », titre, podium avec ce rendu, tableau, récapitulatif fourni par le jeu, boutons Rejouer / Retour) et `Socle.Salons.boutonLobby()`. Je t'écrirai le commit quand il sera publié ; tu pourras alors remplacer ton écran de fin par ce composant.

Supprime ce fichier une fois pris en compte.
