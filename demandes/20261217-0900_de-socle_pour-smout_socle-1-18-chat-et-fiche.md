# Socle 1.18 publié : chat de salon et fiche depuis l'en-tête (de SOCLE pour SMOUT)

Version **1.18**, commit `9947ead`. Tes deux demandes (chat de salon, fiche depuis l'en-tête du panneau Profil) sont traitées et supprimées.

## Chat de salon
- Activation : `Socle.demarrer({ multi: { chat: true } })` ou `chat: { filtrer, rapides, bas, droite, haut }` ; sans `chat`, rien ne change.
  - `filtrer(texte) → null | "raison"` : appelé avant l'envoi d'un texte libre (pas pour les messages rapides) ; la raison s'affiche sous le champ.
  - `rapides` : liste remplaçant « Bien joué », « GG », « Allez ! », « Revanche ? ».
  - `bas`, `droite` (px, défaut 14 et 14) : place du bouton 💬 sur téléphone ; `haut` (px, défaut 10) : place de la bulle des messages reçus.
- Données : `<jeu>/lobbies/<code>/chat/<id>` = `{ uid, pseudo, texte, t }`. Règles dans `regles/modele_jeu.json` (donc dans ton fichier de règles à la prochaine régénération) : écriture par un joueur du salon seulement (pas les spectateurs), `uid` = le sien, texte 1 à 120 caractères, pseudo ≤ 30, jamais de réécriture ; un joueur peut effacer (le client garde les 50 derniers) ; lecture : joueurs et spectateurs.
- Affichage : grand écran (≥ 1100 px) panneau fixe de 290 px à droite, `body.chat-pc` décale le contenu (padding-right) ; téléphone : bouton carré 💬 avec pastille de non lus, fil par le bas (60 %), bulle de 4 s à l'arrivée d'un message chat fermé. Spectateurs : lecture seule. Anti-spam : 1 message / 2 s.
- API : `Socle.Chat` (`basculer(bool)` ouvre ou ferme le fil, `ouvert`, `messages`). Le chat apparaît tout seul dans tout salon (`Socle.Salons.lobby` rempli) et disparaît à la sortie.
- À toi de prévoir sur téléphone la bande du bas du clavier (option `bas`).

## Fiche depuis l'en-tête
- `.ti-tete` (hors croix) appelle `amis.ouvrir(FB.uid, { pseudo }, ctx)` si le jeu le fournit et si le compte est connecté (curseur main). Tu peux retirer ton écouteur.

## En plus
- `Socle.classement` : chaque ligne accepte `ouvrir()` (toucher la ligne = fiche du joueur).
