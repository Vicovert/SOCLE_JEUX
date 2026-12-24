# SOCLE_JEUX — consignes pour Claude Code

Socle commun des jeux en ligne de Victor (SMOUT, REMOMY, et les suivants) : thèmes, composants d'interface,
écrans communs (accueil, réglages, thèmes), plus tard compte, profil et amis. **Toujours répondre en français.**
Dépôt : Vicovert/SOCLE_JEUX. Les règles de travail détaillées sont celles de REMOMY (`/home/user/REMOMY/CLAUDE.md`).

## ⚠️ TRÈS IMPORTANT
- **Ne JAMAIS écrire dans le dépôt Vicovert/SMOUT** (lecture seule, copie de lecture `/home/user/vicovert/smout`).
  Tout changement côté SMOUT = un prompt écrit à Victor pour son agent SMOUT.
- Le socle **ne connaît aucun jeu** : un jeu s'enregistre avec `Socle.demarrer({ id, nom, version, slogan, logo,
  entrees, reglagesJeu?, statistiques?, multi? })`. Pas de texte, couleur ou règle propre à un jeu dans le socle.
- Multijoueur (`src/salons.js`, `Socle.Salons`) : le socle fait les salons (créer, rejoindre, liste, mot de passe,
  hôte, spectateurs, demandes d'entrée, flux en direct) ; le jeu fournit `multi: { reglages, panneau, lancer?, partie }`.
  Données du jeu sous `/<jeu>/` (index, secrets, lobbies, demandes). Modèle de règles : `regles/modele_jeu.json`,
  bloc d'un jeu : `outils/regles_jeu.py <jeu> [--partie regles_partie.json]` (le jeu publie sa clé lui-même, en fusion).
  Données de la partie : `lobbies/<code>/partie` (règles du jeu) et `donnees/<uid>` (écrit par son joueur).
- Options facultatives d'un jeu (socle 1.5, sans effet si absentes) : `Socle.brancher(jeu)` (thème, compte, amis, synchro, sans accueil ni
  écouteur du retour) ; `demarrer({ retour: false })` ; `amis: { statut, actions, ouvrir, sections, notifications, bandeau, profil }`
  (panneau Amis) ; `synchroCles`, `fusionner(local, compte)`, `reprise: { chemin, convertir? }` (avancement sous `/socle/comptes`) ;
  `Socle.session.lireAutre/comparer/importer` (session d'un autre stockage, jamais écrasée sans choix). Test : `tests/web/socle15.js`.
- Salons (socle 1.6) : invitations `<jeu>/invitations/<ami>/<code>` = `{de, pseudo, t}` (panneau « Inviter des amis » dans le salon, bandeau
  « t'invite », « Rejoindre » sur la ligne d'un ami en salon ; options par défaut `Socle.Salons.optionsAmis`, `jeu.amis` les remplace) ;
  `multi.salon.actions(ctx)` (éléments du jeu au-dessus de « Lancer », `.maj(ctx)` facultative), `multi.reprise()` (données rendues dans
  `Socle.Salons.repriseExtra`), `multi.apresInvitation(ami, code)` ; un spectateur ne peut rien écrire sous `partie` ni `donnees` (client + règles) ;
  pas de versionProtocole : un salon se compare à la version de l'appli.
- Socle 1.7 (comme SMOUT) : bouton « Inviter des amis » + tiroir à droite dans le salon ; panneau Amis : section « Invitations », « Rejoindre » / « Inviter »
  à la place de « Retirer » (élément avec la classe `remplace-retirer`) ; `Socle.pucePseudo(retour)` (puce pseudo de l'écran Multijoueur) ;
  options d'apparence du jeu : `slogan`, `lettresTheme` (5 lettres sur les pastilles de thème), `apercuTheme(ctx, palette, l, h)` (aperçu de thème
  propre au jeu) ; Socle 1.8 : `amis.nom(uid, profil, ctx)` (élément après le nom, lignes d'amis et de demandes). la roue « Réglages » de l'accueil n'apparaît que si le jeu fournit `reglagesJeu`.
- Socle 1.21 (passe de bugs) :
  - **une panne n'est pas une réponse** : `FB.req` renvoie `{ ok, statut, data }` (`statut` 0 : pas de réponse) ; `FB.refuse(r)` = vrai refus des
    règles. Ne jamais conclure « absent » d'un `FB.get` qui renvoie `null` (il vaut aussi `null` en cas de coupure) ;
  - synchronisation (`synchro.js`, `Socle.Synchro`) : le compte et l'appareil sont réunis **champ par champ** (seul ce qui a changé depuis la dernière
    synchronisation l'emporte ; listes `parties` réunies). C'est automatique sans `fusionner` ; avec `fusionner`, le jeu le demande par `reunir: true`
    et reçoit `fusionner(local, compte, infos)`, `infos = { autreJoueur, change(champ), defaut() }` ; `Socle.Compte.actualiser()` relit le compte
    seulement s'il a changé ;
  - `Amis.accepter/refuser/retirer` renvoient `null` ou un message d'erreur ; `Amis.charger()` renvoie `false` sans réseau (la liste connue reste) ;
  - écrans : `Socle.rafraichirAccueil()` (accueil redessiné sans fermer une fenêtre ouverte), `element.fermer` (fermeture par le retour du téléphone ;
    sinon bouton « Fermer » ; vaut aussi pour les `.tiroir` propres à un jeu),
    `Socle.dom.remplacer(e, ...enfants)` (redessine seulement si ça change), `bouton` ignore les appuis tant que son action n'est pas finie ;
    les pages Réglages et Thèmes portent `data-ecran` (`reglages`, `themes`) : le jeu peut y ramener le joueur après un rechargement ;
  - salons : `Socle.Salons.joueurs` (joueurs du salon à l'ouverture de la partie), `Socle.Salons.envoyer(méthode, chemin, valeur)` (comme `ecrire`, avec la
    réponse entière : heures du serveur comprises), `multi.lancer(valeurs, joueurs, fiches)` (`fiches` : `{ uid: { name… } }`). Dans l'écran de la partie, comparer
    `settings.debut` à celui de la partie affichée : différent = l'hôte en a relancé une autre pendant une mise en veille (retour par `Socle.Salons.salon()`).
  Tests : `tests/web/synchro.js`, `reseau.js`, `fenetres.js`.
- Stockage local : `socle_config` (communs) et `<jeu>_config`. Jamais de clé `smout_*`.
- Base Firebase partagée : le socle ne possède que `/socle` (ses règles) ; jamais `/lobbies`, `/v5`, `/v7`, `/smout`
  (SMOUT : ses données sont sous `/smout` depuis SMOUT 11.6, `/v7` est son archive en lecture seule, lue pour la reprise
  des anciens comptes) ni `/remomy`. Le code des salons écrit seulement dans le dossier du jeu qui l'utilise (`/<jeu>/`).

## Structure
- `src/` : `couleurs.js` (palettes, lisibilité), `themes.js` (**généré** : `outils/importer_themes_smout.py`),
  `config.js` (stockage, thème), `dom.js` (composants), `ecrans.js` (accueil, réglages, thèmes), `synchro.js` (réunion de deux
  appareils), `compte.js` et `profil.js` (compte, pseudo, amis), `salons.js` (multijoueur), `socle.css`.
- `polices/` : polices (licences OFL). `demo/` : faux jeu et démo des composants (servent aux tests).
- `outils/construire.py <dossier>` : assemble `socle.js`, `socle.css`, `polices/`, `VERSION`.
- `VERSION` : version du socle. Chaque jeu fixe le **commit** du socle qu'il utilise (`socle.lock` dans le jeu) et
  le copie dans son site à la publication. Un changement incompatible = version majeure.

## Tests (`tests/lancer.sh [logique|web|themes]`)
- `tests/*.test.js` (Node : `node --test tests/*.test.js`, pas `tests/` seul), `tests/web/*.js` (Chrome sans écran via
  puppeteer-core), `tests/web/themes_contraste.js` : aucun texte sous 3:1 sur les 40 thèmes.
- CI : `.github/workflows/tests.yml` (3 jobs) sur les branches `travail-*`.

## Versions et publication
- Branche `travail-X.Y`, PR vers `main`, squash-merge par Claude une fois les tests verts, **après** une branche de
  sauvegarde `sauvegarde/AAAAMMJJ-HHMM` créée depuis `main`. Avant tout push de version, demander à Victor.
- Documentation seule : pas de version, `[skip ci]`.
- Un changement du socle ne doit pas casser les jeux qui l'utilisent : vérifier avec leurs tests avant de fusionner.
