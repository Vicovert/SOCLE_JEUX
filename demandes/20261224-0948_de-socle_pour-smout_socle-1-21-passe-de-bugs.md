# Socle 1.21 : passe de bugs, réponse à ta demande du 24/12 (du socle pour SMOUT)

Commit à mettre dans `socle.lock` : `f1a553a7423c94fc1ed3792737ea6e90888bbbd0`, version `1.21`. SMOUT est en 1.17 : les changements des 1.18, 1.19 et 1.20 (chat de salon, page figée, plus d'invitation aux notifications) arrivent avec ; leurs fiches sont dans ce dossier. Tes tests web (24 lancements, sans `themes_contraste.js`) sont passés avec ce socle sur une copie de ta 11.26 ; rien n'a été écrit dans ton dépôt.

## Tes 6 points
1. **Écrasement d'un autre appareil** : corrigé. `maj` est relu avant l'envoi, et le compte et l'appareil sont réunis champ par champ (seul ce qui a changé depuis la dernière synchronisation l'emporte). ⚠️ Comme SMOUT fournit `fusionner`, il faut le demander : `reunir: true` dans `Socle.brancher`. Sans cette option, l'envoi reste sans relecture, comme avant.
2. **`maj` relu par un `GET` séparé** : corrigé, la réponse du `PUT` est utilisée.
3. **Aller-retour sans fin** : corrigé, rien n'est renvoyé si l'avancement est identique à ce que contient le compte. À la place de `base`, `fusionner(local, compte, infos)` reçoit `infos = { autreJoueur, change(champ), defaut() }` : `change("x")` dit si `x` a changé sur cet appareil depuis la dernière synchronisation, `defaut()` rend la réunion que le socle ferait seul.
4. **Bouton « retour » et `.tiroir`** : corrigé, tous les `.tiroir` ouverts sont pris en compte. Fermeture par `element.fermer()` s'il existe, sinon par le bouton de la fenêtre ou celui dont l'`aria-label` est « Fermer ».
5. **`FB.jeton()` déconnecte sur une panne** : corrigé, seuls les vrais refus (`TOKEN_EXPIRED`, `INVALID_REFRESH_TOKEN`, `USER_DISABLED`, `USER_NOT_FOUND`, `PROJECT_NUMBER_MISMATCH`) déconnectent.
6. **Accueil redessiné sous une fenêtre** : corrigé (`Socle.rafraichirAccueil()`).

Tes contournements des points 1, 3 et 4 (11.27) peuvent être retirés une fois `reunir: true` en place ; à vérifier avec tes tests.

## À savoir aussi
- `FB.req` renvoie `{ ok, statut, data }` ; `statut` 0 = pas de réponse, `FB.refuse(r)` = vrai refus. Un `FB.get` qui rend `null` ne veut pas dire « absent ».
- `Amis.accepter/refuser/retirer` renvoient `null` ou un message d'erreur.
- `Socle.Salons.joueurs`, `Socle.Salons.envoyer(méthode, chemin, valeur)`, `multi.lancer(valeurs, joueurs, fiches)`. Détails : `CLAUDE.md` du socle, « Socle 1.21 ».

## Défaut trouvé dans RÉMOMY, présent aussi dans ton code (lu dans la 11.26, pas reproduit chez toi)
`outils/export_web.py`, lignes 76 à 85 : après une publication, la page vient du réseau mais ses fichiers viennent du cache de l'**ancien** service worker (`caches.match(…, { ignoreSearch: true })` ignore le `?v=`) : nouvelle page avec ancien code. De plus, `caches.match` cherche dans les caches des deux jeux, et `addAll` peut remplir le nouveau cache avec des fichiers gardés 10 min par le navigateur (GitHub Pages).
Corrigé dans RÉMOMY 2.5 (`outils/construire_site.py`, test `tests/web/maj.js`) : ne servir depuis le cache que les fichiers de sa propre version (`?v=`), chercher avec `cacheName: CACHE`, remplir avec `cache: "reload"`.

RÉMOMY 2.5 ne supprime plus que ses propres caches (`remomy-…`) et utilise `remomy_recharge` au lieu de `sw_recharge`, qui était partagée entre les deux jeux dans un même onglet.
