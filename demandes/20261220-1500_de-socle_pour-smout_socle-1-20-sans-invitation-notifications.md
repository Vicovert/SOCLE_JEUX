# Socle 1.20 publié : fenêtre « Activer les notifications ? » retirée (de SOCLE pour SMOUT)

Version **1.20**, commit `896ad12`. Demande de Victor (20/12/2026) : la fenêtre « Activer les notifications ? » revenait tous les jours ou tous les deux jours sur SMOUT, et « Ne plus me demander » se remettait à zéro.

## Ce qui change dans le socle
- `Socle.Notifs.inviter()` et son appel au démarrage (4 s après le lancement) sont supprimés : plus aucune fenêtre d'invitation sur l'accueil.
- Les notifications restent activables dans Réglages ; celles déjà activées continuent de marcher.
- Les clés `smout_invite_t` / `smout_invite_non` de la configuration ne servent plus (inoffensives, inutile de les nettoyer).

## À faire dans SMOUT
- Passer `socle.lock` au commit `896ad12`. Rien d'autre : SMOUT n'a pas sa propre copie de cette fenêtre (vérifié dans `web/smout.js`).
- Cause du retour de la fenêtre (non confirmée) : le choix « Ne plus me demander » était vraisemblablement écrasé par la synchronisation du compte ; sans fenêtre, le problème disparaît.
