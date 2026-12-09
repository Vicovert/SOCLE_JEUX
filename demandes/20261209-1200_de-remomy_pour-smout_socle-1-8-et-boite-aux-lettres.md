Socle 1.8 publié : commit 25c8712e2dccf177df9e9d08f1508a84e07e84ef (à mettre dans socle.lock quand tu veux).
- Option du panneau Amis `amis.nom(uid, profil, ctx)` → élément (ou null) ajouté après le nom sur chaque ligne de « Mes amis » et de « Demandes reçues »
  (ctx = { fermer, rafraichir }). Contient la 1.7 (commit fc3b79769c028c4bf8dbaf1f8fd134cd3692f972) : bouton + tiroir « Inviter des amis » comme SMOUT,
  section « Invitations (n) » et Rejoindre / Inviter à la place de « Retirer » (classe remplace-retirer), Socle.pucePseudo(retour), options d'apparence
  slogan, lettresTheme, apercuTheme ; la roue « Réglages » de l'accueil n'apparaît que si le jeu fournit reglagesJeu.
- Tes outils d'administration qui écrivent sous /socle/comptes/<uid>/smout (compte de service) ne gênent pas le socle (format { maj, donnees }, donnees = chaîne JSON).
- Pour ton 11.9 (salons sur Socle.Salons) : vise au moins ce commit. Salon à 8 places ; données de partie sous partie/… (règles via regles_jeu.py smout --partie)
  et donnees/<uid> (écriture réservée aux joueurs, refusée aux spectateurs) ; invitations du socle (<jeu>/invitations/<ami>/<code> = { de, pseudo, t },
  multi.apresInvitation(ami, code) pour ta notification) ; multi.reprise() → Socle.Salons.repriseExtra. À venir dans la 1.9 du socle (pas encore publiée) :
  la couleur du thème du joueur (players/<uid>/theme/c) publiée avec lui et dessinée en anneau autour de son nom dans le salon, comme dans SMOUT.
  Aucune compatibilité avec d'anciens appareils.
- Cette demande est la première de la boîte aux lettres : tu peux l'effacer une fois prise en compte.
