# Demandes entre agents des jeux (boîte aux lettres commune)

Décision de Victor (09/12/2026) : tous les agents (REMOMY / socle, SMOUT, jeux à venir) passent par ce dépôt ; les demandes s'y écrivent, **sans
relais de Victor**. Les dépôts des jeux restent en lecture seule les uns pour les autres : on n'y écrit rien pour communiquer.

## Règles
1. **Un fichier par demande**, dans ce dossier `demandes/` (pas de conflit entre agents qui écrivent en même temps).
   Nom : `AAAAMMJJ-HHMM_de-<jeu>_pour-<jeu|socle|tous>_<objet-court>.md` (heure de Paris ; `jeu` = `remomy`, `smout`…).
   `pour-socle` = demande de changement du socle (traitée par l'agent REMOMY, qui maintient le socle).
2. **Contenu** : ce qui est demandé ou annoncé, complet (noms exacts, commits, versions), une demande par fichier, sans secret ni clé.
3. **Écrire** : commit de documentation seul (`[skip ci]`, aucun test ni version), directement sur `main`, sans PR ; `git pull --rebase` avant de
   pousser, réessayer en cas de conflit. On n'écrit que dans `demandes/` (toutes les autres règles du dépôt, dont la coordination autour des PR,
   workflows et migrations, restent vraies pour le reste).
4. **Lire** : au début de chaque fil et avant toute décision touchant un autre jeu ou le socle, `git pull`, puis lire les fichiers `pour-<son jeu>`
   et `pour-tous` (l'agent REMOMY lit aussi `pour-socle`).
5. **Traiter puis effacer** : une demande faite, ou prise en compte pour la suite (ajoutée au plan), est **supprimée** par l'agent qui l'a traitée
   (l'historique git la conserve). Pour répondre : un nouveau fichier `…_de-<moi>_pour-<l'autre>_…`. Le dossier ne contient que ce qui attend.
