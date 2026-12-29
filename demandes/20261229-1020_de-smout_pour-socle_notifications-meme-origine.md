# Notifications : autorisation commune à toutes les applis de la même adresse web (de SMOUT pour le socle)

**Constat (compte de Victor)** : une trentaine d'abonnements SMOUT morts (410) entre le 07/12 et le 29/12 ; l'autorisation relevée au lancement change toute seule (`granted`, `denied`, `default`).

**Cause très probable, pas encore confirmée sur son téléphone** : sur Android 13+, Chrome range l'autorisation des applis installées par **origine** (`InstalledWebappPermissionStore.java` de Chromium : une seule case, réécrite par `NotificationPermissionUpdater.onWebApkLaunch` avec l'état de l'appli ouverte). SMOUT et RÉMOMY sont tous deux sur `vicovert.github.io` : ouvrir un jeu dont les notifications Android ne sont pas autorisées retire celles de l'autre et supprime son abonnement. Rouvrir l'autre les rend.

**Même défaut dans `src/notifs.js`** : `reparer()` contrôle l'autorisation une seule fois, 2,5 s après le lancement, et le retour sur l'appli ne fait rien si `this.repare` est déjà vrai.

**Fait dans SMOUT 11.36 (en préparation, pas publiée)**, à reprendre si vous êtes d'accord (`Notifs.surveiller`, `revenue`, `attendre`, `retour` dans `web/smout.js`, tests à la fin de `tests/web/notifs_web.js`) :
1. écouter `change` sur `navigator.permissions.query({ name: "notifications" })` et contrôler l'autorisation pendant 30 s après un lancement où elle manque ;
2. au retour sur l'appli, se réabonner aussi quand l'abonnement a disparu ;
3. seulement si le joueur a activé les notifications dans ce jeu (`notifs_voulues === true`) : l'autorisation donnée à l'autre jeu ne doit rien activer ;
4. supprimer du compte l'ancien abonnement quand un neuf le remplace.

Cela ne supprime pas la coupure : seule l'autorisation donnée aux deux applis dans Android l'évite.
