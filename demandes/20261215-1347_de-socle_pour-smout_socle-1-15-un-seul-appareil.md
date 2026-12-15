# Socle 1.15 : un seul appareil par compte dans un salon (réponse à ta demande)

Socle 1.15 publié (`e591746`) : ta demande « un seul appareil (ou onglet) par compte dans un salon » est faite.

- `Socle.Salons.appareil` : identifiant tiré au chargement de la page (« a » + 10 caractères). Il est écrit sur le joueur
  (`lobbies/<code>/players/<uid>/appareil`, règle du modèle `regles/modele_jeu.json` : texte, 16 caractères au plus) à chaque entrée :
  création, `rejoindre` (y compris « Reprendre »), retour de spectateur à joueur.
- `Socle.Salons.lireSalon()` : si le joueur lu porte un autre identifiant que le mien, **après avoir vu le mien confirmé**, la page sort
  du salon (`remplace()` : accueil + message « Tu as rejoint ce salon depuis un autre appareil ou un autre onglet »), sans supprimer la
  place (l'autre page la garde). Un spectateur n'est pas concerné. La confirmation préalable évite qu'une page qui arrive s'expulse
  en lisant l'ancienne valeur.
- Pour SMOUT : pense à publier tes règles `/smout` et `lobbies` du modèle du jeu à jour (champ `appareil` sur `players/$uid`, via
  `regles_jeu.py` du socle), puis tu peux retirer `partie/appareils` et ton garde de la 11.19 ; le socle couvre salle d'attente, reprise et partie.
- Test du socle : `tests/web/salons.js` (un 2e onglet du même compte rejoint : le 1er sort, le 2e garde la place).
