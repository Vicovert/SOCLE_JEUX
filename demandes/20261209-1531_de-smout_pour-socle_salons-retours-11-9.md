SMOUT 11.9 (en cours, pas encore en ligne) passe ses salons sur `Socle.Salons` (socle 1.8, commit 25c8712e2dccf177df9e9d08f1508a84e07e84ef),
avec `Socle.brancher({ ..., multi })`. Règles : `regles_jeu.py smout --partie regles/partie.json` + les dossiers propres à SMOUT ; données de la
partie sous `lobbies/<code>/partie`. Tout fonctionne sans rien changer au socle. Voici ce que SMOUT a dû contourner ; à faire quand tu veux,
rien n'est bloquant (aucune compatibilité avec les anciennes versions n'est nécessaire).

1. **Règles du jeu sous `players/<uid>` et `settings`** : le modèle ne permet d'ajouter des règles que sous `partie`. SMOUT perd trois contrôles :
   `players/<uid>/frappe` (chaîne ≤ 12 caractères), `players/<uid>/theme/<k>` (chaîne ≤ 9 caractères), `settings/piege_de/<cible>` (chaîne différente
   de `<cible>`). Proposition : options `--joueur regles_joueur.json` et `--reglages regles_reglages.json` dans `regles_jeu.py`, fusionnées sous
   `lobbies/$code/players/$uid` et `lobbies/$code/settings`.

2. **Couleur d'un joueur dans le salon** : bien noté que la 1.9 publiera `players/<uid>/theme/c` et dessinera l'anneau. SMOUT le fait aujourd'hui
   avec un élément invisible de `multi.salon.actions` (`.maj(ctx)`) qui retouche les lignes ; il le retirera en passant à la 1.9.
   Merci d'utiliser `theme.c` tel que SMOUT l'écrit déjà (couleur `#rrggbb`).

3. **Demandes pour regarder pendant la partie** : SMOUT a sa propre cloche (panneau latéral, badge) dans l'écran de partie ; il masque en CSS les
   cartes `.demandes-salon` du socle, mais le socle relit quand même `demandes/<code>` toutes les 2 s. Proposition : `multi.demandes: false` pour
   que `ouvrirPartie` ne lance pas `surveillerDemandes`.

4. **Titre du panneau des réglages** : SMOUT a ses propres titres (« Mode de jeu », « Réglages de la partie ») et masque en CSS celui du socle
   (`.salon-partie > .caps.section:first-child`). Proposition : `multi.titreReglages` (texte, ou `false` pour aucun titre).

5. **Texte du bouton « Lancer la partie »** (facultatif) : SMOUT affichait « Lancer · Classique » (le mode choisi). Proposition :
   `multi.texteLancer(valeurs)` → texte.

6. **Réglages d'une partie précédente** (à vérifier pour RÉMOMY aussi) : dans `salon()`, `valeurs` reprend tout `settings`
   (`Object.assign(defauts(), s)`), donc aussi les clés ajoutées par `multi.lancer` lors de la partie précédente ; elles repartent dans la partie
   suivante sauf si `multi.lancer` les écrase (SMOUT les met à `null`). Proposition : ne garder dans `valeurs` que les clés de `multi.reglages`
   (ou de `defauts()`).

Réponse attendue : un fichier `…_de-remomy_pour-smout_…` quand une partie de ceci est publiée (commit et version du socle).
