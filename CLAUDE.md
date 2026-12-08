# SOCLE_JEUX — consignes pour Claude Code

Socle commun des jeux en ligne de Victor (SMOUT, REMOMY, et les suivants) : thèmes, composants d'interface,
écrans communs (accueil, réglages, thèmes), plus tard compte, profil et amis. **Toujours répondre en français.**
Dépôt : Vicovert/SOCLE_JEUX. Les règles de travail détaillées sont celles de REMOMY (`/home/user/REMOMY/CLAUDE.md`).

## ⚠️ TRÈS IMPORTANT
- **Ne JAMAIS écrire dans le dépôt Vicovert/SMOUT** (lecture seule, copie de lecture `/home/user/vicovert/smout`).
  Tout changement côté SMOUT = un prompt écrit à Victor pour son agent SMOUT.
- Le socle **ne connaît aucun jeu** : un jeu s'enregistre avec `Socle.demarrer({ id, nom, version, slogan, logo,
  entrees, reglagesJeu?, statistiques? })`. Pas de texte, couleur ou règle propre à un jeu dans le socle.
- Stockage local : `socle_config` (communs) et `<jeu>_config`. Jamais de clé `smout_*`.
- Base Firebase partagée (phase 2) : le socle ne possède que `/socle` ; jamais `/lobbies`, `/v5`, `/v7`, `/remomy`.

## Structure
- `src/` : `couleurs.js` (palettes, lisibilité), `themes.js` (**généré** : `outils/importer_themes_smout.py`),
  `config.js` (stockage, thème), `dom.js` (composants), `ecrans.js` (accueil, réglages, thèmes), `socle.css`.
- `polices/` : polices (licences OFL). `demo/` : faux jeu et démo des composants (servent aux tests).
- `outils/construire.py <dossier>` : assemble `socle.js`, `socle.css`, `polices/`, `VERSION`.
- `VERSION` : version du socle. Chaque jeu fixe le **commit** du socle qu'il utilise (`socle.lock` dans le jeu) et
  le copie dans son site à la publication. Un changement incompatible = version majeure.

## Tests (`tests/lancer.sh [logique|web|themes]`)
- `tests/*.test.js` (Node : `node --test tests/*.test.js`, pas `tests/` seul), `tests/web/*.js` (Chrome sans écran via
  puppeteer-core), `tests/web/themes_contraste.js` : aucun texte sous 3:1 sur les 40 thèmes.
- CI : `.github/workflows/tests.yml` (3 jobs) sur les branches `travail-*`.

## Versions et publication
- Branche `travail-X.Y`, PR vers `main`, squash-merge par Claude une fois les tests verts, **après** une branche de
  sauvegarde `sauvegarde/AAAAMMJJ-HHMM` créée depuis `main`. Avant tout push de version, demander à Victor.
- Documentation seule : pas de version, `[skip ci]`.
- Un changement du socle ne doit pas casser les jeux qui l'utilisent : vérifier avec leurs tests avant de fusionner.
