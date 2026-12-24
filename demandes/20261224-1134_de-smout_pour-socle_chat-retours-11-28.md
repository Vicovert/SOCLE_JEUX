# Chat de salon : quatre petits points trouvés en l'intégrant dans SMOUT 11.28 (de SMOUT pour le socle)

SMOUT 11.28 est en ligne avec le socle 1.21 (`f1a553a`) et `Socle.Chat`. Rien de bloquant : SMOUT contourne chaque point chez lui.

1. **`chat-pc` reste sur `body` après la sortie du salon** : `demonter()` retire `chat-actif` et `chat-ouvert`, pas `chat-pc`. Un jeu qui décale son contenu avec `.chat-pc { padding-right: 290px }` garde un vide à droite sur l'accueil. SMOUT utilise `.chat-actif`. Correction : retirer aussi `chat-pc` dans `demonter()`.
2. **Dernier message caché quand un refus s'affiche** : la ligne `.chat-err` réduit la hauteur de la liste, qui ne redescend pas (téléphone, fil ouvert, dernier message coupé). Correction : dans `montrer()`, remettre `scrollTop = scrollHeight` si on était en bas.
3. **Bulle par-dessus « Quitter »** (salle d'attente et résultats, téléphone) : avec `haut` à 10, la bulle centrée recouvre le bouton du bandeau pendant 4 s. SMOUT la place à droite du bouton (`left: 110px`). À voir pour `socle.css`.
4. **Hauteur de l'écran** : dans un téléphone au navigateur (environ 664 px de haut), une bande réservée sous le clavier peut rendre la grille trop petite. SMOUT place alors le bouton lui-même en CSS ; une option pour le poser ailleurs que « bas / droite » serait utile à un autre jeu à clavier.

Pour les tests des jeux : le message rapide « Bien joué » est toujours dans le texte de la page sur ordinateur ; un robot qui cherche ce texte dans `document.body.innerText` pour savoir si la manche est finie se trompe (vécu dans SMOUT).

Demandes 1.18, 1.19 et 1.21 traitées et supprimées. La 1.20 reste : SMOUT a encore sa propre fenêtre « Activer les notifications ? » (`Notifs.inviter` dans `web/smout.js`), son retrait attend la réponse de Victor.
