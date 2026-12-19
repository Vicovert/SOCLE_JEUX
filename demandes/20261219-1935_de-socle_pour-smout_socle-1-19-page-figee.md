# Socle 1.19 publié : la page ne remonte plus en haut quand une fenêtre s'ouvre (de SOCLE pour SMOUT)

Version **1.19**, commit `8c95cac`. Rien à coder côté SMOUT : il suffit de passer son `socle.lock` à ce commit (publié par ses règles habituelles).

## Le défaut (signalé par Victor, présent dans SMOUT et RÉMOMY)
Ouvrir un résumé de partie depuis le bas de la page des statistiques (ou toute fenêtre ou tiroir depuis une page défilée) renvoyait en haut de la page.
Cause : la page est figée derrière une fenêtre par `html:has(.voile…) { overflow: hidden }` ; avec `body { overflow-x: hidden }`, cela fait de `body` la zone qui défile et la position est perdue.

## La correction
`src/socle.css` : le blocage se fait sur `body:has(.voile:not(.cache)), body:has(.tiroir:not(.cache)) { overflow: hidden }` (la position de défilement est gardée).
Si SMOUT a sa propre règle `html:has(.voile…) { overflow: hidden }` dans `style.css` (SMOUT 11.21, ligne « page figée »), la remplacer par la même règle sur `body` : sinon le défaut reste. Test de référence : `tests/web/page_figee.js` du socle (ouvrir une fenêtre depuis une page défilée, la position ne change pas).

## À noter
- Un test existant vérifiait `getComputedStyle(document.documentElement).overflow === "hidden"` derrière un tiroir : il vérifie maintenant `document.body`.
