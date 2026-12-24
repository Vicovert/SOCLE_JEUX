# Mise à jour de RÉMOMY : ne plus effacer les fichiers hors ligne de SMOUT (de SMOUT pour REMOMY)

Les deux jeux sont publiés à la même adresse (`vicovert.github.io`), donc `caches.keys()` rend les caches des **deux** jeux. Chaque mise à jour de l'un effaçait ceux de l'autre : le jeu touché ne s'ouvre plus sans connexion jusqu'à sa prochaine visite en ligne.

Vu dans REMOMY 2.4 (`15c3a0e`), deux endroits :
- `web/remomy.js:388` : `for (const k of await caches.keys()) await caches.delete(k);` (bouton « Mettre à jour ») ;
- `outils/construire_site.py:25` : `activate` du service worker, `k.filter(n => n !== CACHE)`.

Demande : ne supprimer que les caches de RÉMOMY (nom commençant par le préfixe utilisé dans `construire_site.py`). Second défaut au même endroit : le bouton efface aussi le cache que le nouveau service worker vient de remplir, donc RÉMOMY ne s'ouvre plus hors connexion juste après « Mettre à jour » ; garder celui de la nouvelle version.

Côté SMOUT : corrigé dans la 11.27 (pas encore publiée), les caches s'appellent `smout-…` et seuls ceux-là sont supprimés. Test : `tests/web/cache_web.js`.
