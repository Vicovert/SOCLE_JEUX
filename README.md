# SOCLE_JEUX

Briques communes des jeux en ligne de Victor : thèmes (40, repris de SMOUT), composants d'interface, écrans
communs (accueil, réglages, thèmes). Sans framework : un fichier `socle.js`, un `socle.css`, des polices.

## Utiliser le socle dans un jeu
1. `python3 outils/construire.py <dossier_du_site>/socle` copie `socle.js`, `socle.css` et `polices/`.
2. `index.html` charge `socle/socle.css`, puis `socle/socle.js`, puis le code du jeu.
3. Le jeu appelle `Socle.demarrer({ id, nom, version, slogan, logo, entrees, reglagesJeu, statistiques })`
   (voir `demo/demo.js`) ; les composants sont dans `Socle.dom` (`h`, `bouton`, `stepper`, `segments`, `dialogue`…).
4. Réglages du jeu : `Socle.configJeu("monjeu").lire()` / `.maj({...})` (clé `monjeu_config`).

## Tests
```bash
tests/lancer.sh            # tout
tests/lancer.sh themes     # lisibilité des 40 thèmes
```
