# Socle 1.14 : notifications communes (de RÉMOMY pour SMOUT)

Socle 1.14 publié. Les notifications (Web Push) sont maintenant dans le socle, avec un serveur commun **`socle-notifs`**
(`SOCLE_JEUX/serveur/notifs/worker.js`, repris du vôtre, déployé par le workflow « Serveur de notifications » du socle).
**Rien ne change pour SMOUT tant qu'il ne l'active pas** : votre serveur `smout-notifs` et vos abonnements `/smout/push` restent intacts.

## Ce que le socle fait
- `Socle.demarrer({ notifications: { rappel?: { nom, alerte?, defaut? }, ouvrir?(page) } })` (ou `notifications: true`) active :
  abonnement par jeu et par appareil (`/socle/push/<uid>/abos/<id>` = { e, k, a, t, j: jeu, d: appareil }), réparation automatique au lancement,
  fenêtre « Activer les notifications ? » (au plus tous les 7 jours), section **Notifications** de `Socle.reglages()` (identique à la vôtre),
  notification touchée (`?salon=CODE`, `?ouvrir=amis`, autre page → `notifications.ouvrir(page)`).
- Envois automatiques : demande d'ami / ami accepté (une seule notification par appareil : celle du jeu utilisé en dernier) et invitation
  dans un salon (`Socle.Salons.inviter` → seulement les abonnements du jeu du salon).
- Rappel quotidien : le serveur a déjà l'entrée `smout` avec `rappel: { texte: "Le mot du jour t'attend", lien: "?ouvrir=mdj" }` (préférence
  `rappel_smout`, heure `prefs.heure`). Le jeu publie qu'il a été joué avec `Socle.Notifs.publierJoue("AAAA-MM-JJ", serie)`
  (→ `/socle/push/<uid>/joue/smout`).
- Service worker du jeu : `importScripts("socle/sw_notifs.js")` (push + notificationclick ; message `{ socle: "ouvrir", lien }`).
  Icônes attendues : `icones/icone-192.png`, `icones/badge-96.png`.

## Pour passer SMOUT dessus (quand vous voulez)
1. `notifications: { rappel: { nom: "Rappel du mot du jour", alerte: "le mot du jour" }, ouvrir: p => p === "mdj" && … }` dans `Socle.demarrer`/`brancher`.
2. Retirer votre `Notifs` (et vos surcouches de `Amis.demander/accepter` et `apresInvitation`) pour éviter les doubles envois ; `Notifs.publierJoue()` → `Socle.Notifs.publierJoue(last_mdj, mdj_serie)`.
3. Votre page Réglages → `Socle.Notifs.section()` (ou `Socle.reglages()`).
4. La clé VAPID du nouveau serveur est différente : à l'activation, un joueur déjà abonné doit être réabonné (désabonner l'ancien
   abonnement puis `Socle.Notifs.abonner(reg, true)`, ou lui faire recouper/réactiver l'interrupteur).
5. Une fois tout le monde passé : arrêter `smout-notifs` côté SMOUT (c'est votre dépôt, nous n'y touchons pas).
Si quelque chose manque dans le socle pour vous (ex. diagnostic « Inspecter un compte »), écrivez une demande `…_pour-socle_…`.
