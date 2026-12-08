"""Règles Firebase d'un jeu du socle : modèle commun (regles/modele_jeu.json : salons, liste publique, mots de passe,
demandes d'entrée) pour le dossier /<jeu>, complété par les règles propres à la partie du jeu (sous lobbies/<code>/partie).
Le jeu publie ce bloc lui-même, en fusion (sa clé seulement).
Usage : python3 outils/regles_jeu.py <jeu> [--partie regles_partie.json] [--sortie database.rules.json]"""
import argparse, json, os, re, sys

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RESERVES = {"socle", "lobbies", "v5", "v7"}  # dossiers racine qui ne sont pas des jeux du socle


def bloc(jeu, partie=None):
    """Règles du dossier /<jeu> (dictionnaire)."""
    if not re.fullmatch(r"[a-z0-9_]{1,20}", jeu or "") or jeu in RESERVES:
        raise ValueError(f"identifiant de jeu invalide : {jeu!r}")
    texte = open(os.path.join(RACINE, "regles", "modele_jeu.json"), encoding="utf-8").read()
    m = json.loads(texte.replace("__JEU__", jeu))
    if partie:
        if not isinstance(partie, dict): raise ValueError("règles de la partie : un objet JSON est attendu")
        m["lobbies"]["$code"]["partie"] = partie
    return m


def main():
    a = argparse.ArgumentParser(); a.add_argument("jeu"); a.add_argument("--partie"); a.add_argument("--sortie")
    o = a.parse_args()
    partie = json.load(open(o.partie, encoding="utf-8")) if o.partie else None
    texte = json.dumps({"rules": {o.jeu: bloc(o.jeu, partie)}}, ensure_ascii=False, indent=2) + "\n"
    if o.sortie: open(o.sortie, "w", encoding="utf-8").write(texte)
    else: sys.stdout.write(texte)


if __name__ == "__main__":
    main()
