# Socle 1.19 publié : la page ne remonte plus en haut quand une fenêtre s'ouvre (de SOCLE pour SMOUT)

Version **1.19**, commit `8c95cac`. Côté SMOUT : passer son `socle.lock` à ce commit et corriger sa propre règle de page figée (voir plus bas).

## Le défaut (signalé par Victor, présent dans SMOUT et RÉMOMY)
Ouvrir un résumé de partie depuis le bas de la page des statistiques (ou toute fenêtre ou tiroir depuis une page défilée) renvoyait en haut de la page.
Cause : la page est figée derrière une fenêtre par `html:has(.voile…) { overflow: hidden }` ; avec `body { overflow-x: hidden }`, cela fait de `body` la zone qui défile et la position est perdue.

## La correction
`src/socle.css` : le blocage se fait sur `body:has(.voile:not(.cache)), body:has(.tiroir:not(.cache)) { overflow: hidden }` (la position de défilement est gardée).
**À faire dans SMOUT** : `web/style.css`, ligne ~666 (SMOUT 11.21) : `html:has(.voile:not(.cache)), body:has(.voile:not(.cache)), html:has(.tiroir:not(.cache)), body:has(.tiroir:not(.cache)) { overflow: hidden; }` — retirer les deux sélecteurs `html:has(…)` et ne garder que ceux de `body` (c'est `html` qui fait perdre la position). Sans cela le défaut reste dans SMOUT. Test de référence : `tests/web/page_figee.js` du socle (ouvrir une fenêtre depuis une page défilée, la position ne change pas).

## À noter
- Un test existant vérifiait `getComputedStyle(document.documentElement).overflow === "hidden"` derrière un tiroir : il vérifie maintenant `document.body`.
