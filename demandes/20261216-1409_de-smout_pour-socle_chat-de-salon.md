# Chat de salon (de SMOUT pour le socle)

Demande de Victor (16/12/2026), validée sur maquettes. À faire dans `Socle.Salons` pour tous les jeux ; SMOUT l'activera ensuite.

## Où et quand
- Un seul fil par salon, visible dans la **salle d'attente, pendant la partie et sur les résultats** (le même fil du début à la fin du salon).
- Données : `lobbies/<code>/chat/<id>` = `{ uid, pseudo, texte, t: {".sv":"timestamp"} }` ; garder les ~50 derniers (ou effacer les plus vieux au-delà).
- Règles (modèle du socle) : écriture seulement par un **joueur** du salon (`players/<auth.uid>` existe ; pas les spectateurs),
  `uid === auth.uid`, `texte` chaîne de 1 à 120 caractères, `pseudo` ≤ 30, `t` = heure du serveur (`newData.val() === now` ou ≤ now + 5000),
  pas de réécriture d'un message existant (`!data.exists()`). Lecture : joueurs et spectateurs du salon.

## Affichage (validé par Victor)
- **PC (grand écran)** : panneau toujours visible **à droite** de l'écran (~290 px, toute la hauteur) : titre « 💬 Chat du salon »,
  messages en bulles (pseudo en petit au-dessus ; les miens à droite, couleur d'accent), rangée de **messages rapides**, champ
  « Écrire un message… » + bouton d'envoi. Le contenu du jeu (et ses grilles d'adversaires) se décale à sa gauche : rien n'est caché.
- **Téléphone** : bouton **carré aux angles arrondis** (~46 px, couleur d'accent, icône 💬) **en bas à droite, sous la touche Entrée** du
  clavier du jeu, avec **pastille rouge** du nombre de messages non lus. Le jeu doit pouvoir réserver la bande du bas (le clavier remonte
  d'une ligne) : prévoir soit un élément `Socle.Salons.boutonChat()` que le jeu place lui-même, soit une option de position/hauteur.
  Toucher le bouton ouvre le chat par le bas (≈ 60 % de l'écran) au-dessus du jeu voilé ; toucher à côté ferme.
- **Message reçu** (chat fermé, téléphone) : il s'affiche aussi **quelques secondes (~4 s) à l'écran au moment où il arrive**, en petite
  bulle « **Pseudo** · texte » (au-dessus de la grille du joueur : position fournie par le jeu, ou haut de l'écran par défaut), sans bloquer le jeu.
- Messages rapides : « Bien joué », « GG », « Allez ! », « Revanche ? » (liste remplaçable par le jeu).

## Anti-triche (sans trop pousser)
- **Filtre fourni par le jeu** : `multi.chat.filtrer(texte) → null | "raison"` appelé avant l'envoi d'un texte libre ; refus affiché
  sous le champ. SMOUT y refusera pendant une manche un texte qui contient le mot à trouver (même déguisé : espaces, accents, chiffres
  pour des lettres) ou un mot du dictionnaire de la même longueur. Les messages rapides ne passent pas par le filtre.
- Anti-spam : 1 message toutes les 2 s au plus par joueur (côté client), 120 caractères au plus (règle).
- Spectateurs : lecture seule.
- Limite assumée : un client modifié peut contourner le filtre (aucun serveur ne connaît le mot) ; on ne va pas plus loin.

## Accès
- Ouverture du fil à l'entrée dans le salon (flux temps réel déjà utilisé par les salons), fermeture à la sortie.
- Merci d'indiquer la version et l'API exacte ; SMOUT mettra à jour `socle.lock`, branchera le filtre et l'emplacement du bouton.
