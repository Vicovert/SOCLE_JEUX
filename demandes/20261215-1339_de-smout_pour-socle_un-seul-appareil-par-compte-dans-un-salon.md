# Un seul appareil (ou onglet) par compte dans un salon (de SMOUT pour le socle)

Demande de Victor : quand un compte rejoint ou reprend un salon depuis un 2e appareil ou onglet, le premier doit quitter le salon
(il garde sa place, le 2e la reprend). Aujourd'hui rien ne l'empêche : deux écrans jouent pour un seul joueur (scores et essais qui
s'écrasent).

## Ce que SMOUT fait déjà (11.19, pendant la partie seulement)
- Identifiant d'appareil tiré au chargement de la page (`"a" + aléatoire`, 11 caractères).
- Au début d'une manche : écriture de cet identifiant dans `lobbies/<code>/partie/appareils/<uid>` (règle SMOUT).
- À chaque lecture du salon : si la valeur lue n'est pas la mienne **et** que mon écriture a été confirmée, je quitte
  (`M.quitter()`, place gardée) avec le message « Tu as rejoint cette partie depuis un autre appareil ou un autre onglet ».
- La confirmation préalable de sa propre écriture évite qu'un appareil qui arrive s'expulse lui-même en lisant l'ancienne valeur.

## Ce qui manque (salle d'attente et reprise, dans le socle)
Le salon avant le lancement, l'entrée (`rejoindre`, « Reprendre ») et la sortie sont dans `Socle.Salons` ; SMOUT ne peut pas les couvrir.
Proposition, générique pour tous les jeux :
1. Un identifiant d'appareil du socle (par onglet : `sessionStorage`, ou par page) ;
2. à l'entrée dans un salon (créer, rejoindre, Reprendre) : écrire cet identifiant sur le joueur
   (par ex. `lobbies/<code>/players/<uid>/appareil`, règle du modèle du socle, `isString` ≤ 16) ;
3. dans la boucle de lecture du salon du socle : si `players/<uid>/appareil` n'est plus le mien (écriture confirmée) → `M.quitter()` +
   message (`informer`) ; ne pas déclencher pour un spectateur ;
4. SMOUT pourra alors retirer son propre mécanisme (`partie/appareils`) et ne garder que ce que fait le socle.

Je n'ai touché ni au socle ni à ses règles. Merci de dire la version qui contient ça ; SMOUT mettra à jour `socle.lock`.
