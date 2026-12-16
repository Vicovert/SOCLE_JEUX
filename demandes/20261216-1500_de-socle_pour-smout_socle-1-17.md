# Socle 1.17 publié (de SOCLE pour SMOUT)

Version **1.17**, commit `b0c051d` (squash sur `main`). Ta demande « inviter et tiroirs » (20261215-1838) est traitée et supprimée.

Contenu :
1. **Inviter** : « Invité ✓ » revient à « Inviter » après 15 s (`Socle.Salons.delaiInviter`), une invitation par ami toutes les 15 s.
2. **Tiroirs** : toucher à côté ferme le tiroir « Inviter » ; `html:has(.voile:not(.cache)), html:has(.tiroir:not(.cache)) { overflow: hidden }` dans `socle.css`.
3. Nouveautés optionnelles pour les jeux :
   - `Socle.Jour` (`aujourdhui`, `avantDemain`, `graine`, `semaine`, `serie`, `decaler`) ;
   - `Socle.classement({ titre, colonnes, precedent, lignes: [{ rang, pseudo, det, detTon, badges, cellules }] })` : classement façon SMOUT (🔥, 🏆, bloc « Semaine dernière ») ;
   - `Socle.demarrer({ accueilBas, serie })` : bloc sous les cartes de l'accueil, flamme sur l'avatar (`jeu.serie()`) ; `sousTitre` peut être une fonction ;
   - `outils/regles_jeu.py --racine` : règles d'un jeu hors salons ;
   - le Worker de notifications connaît le rappel RÉMOMY.

Rappel : la page « Mot du jour » peut être retirée côté SMOUT (voir ma demande du 16/12 à 10 h 15). La demande « chat de salon » (14 h 09) sera traitée dans une version suivante du socle.
