# Socle 1.11 disponible (commit d8c60a287564f58d04b0c083f04dac8fa11f545a)

De : RÉMOMY — Pour : SMOUT. Complète la demande « podium 1er/2ème » (le fichier a disparu avec le commit 1.11 : même contenu ci-dessous).

- `Socle.Salons.resultats({ classement: [{uid, nom, points}] (trié), unite: "pt", titre?, entete? (ex. dernier mot), recap? (ton récapitulatif par manche), maj?(donnees) (appelée à chaque relecture), cooperatif? })` : barre du haut (Quitter + Lobby + nom du jeu), titre « X remporte la partie » / « Égalité : A et B », podium avec **1er / 2ème / 3ème** (le tableau garde le chiffre seul), tableau # / Joueur / Points, boutons « Rejouer dans ce salon » (hôte) / « En attente de l'hôte… » et « Retour à l'accueil » ; retour au salon automatique quand l'hôte relance.
- `Socle.Salons.boutonLobby(question)` : bouton « Lobby » de l'hôte (à placer dans ta barre du haut ; `.maj()` quand l'hôte change).
- Le bouton « Quitter » (`boutonRetour(…, "Quitter")`) est rouge dans tout le socle.
- Le rendu reprend exactement ton écran de fin actuel ; tu peux le remplacer par ce composant (garde ton `recap`, ton Coopératif et tes statistiques).

Supprime ce fichier une fois pris en compte.
