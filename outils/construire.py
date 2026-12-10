"""Assemble le socle dans le dossier donné : socle.js, socle.css, polices/, VERSION.
Usage : python3 outils/construire.py dist"""
import os, shutil, sys

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ORDRE = ["couleurs.js", "themes.js", "config.js", "dom.js", "ecrans.js", "compte.js", "profil.js", "salons.js", "stats.js"]

def construire(sortie):
    os.makedirs(sortie, exist_ok=True)
    morceaux = []
    for f in ORDRE:
        p = os.path.join(RACINE, "src", f)
        if os.path.exists(p):
            morceaux.append(f"/* ===== {f} ===== */\n" + open(p, encoding="utf-8").read())
    version = open(os.path.join(RACINE, "VERSION"), encoding="utf-8").read().strip()
    with open(os.path.join(sortie, "socle.js"), "w", encoding="utf-8") as g:
        g.write(f'/* Socle {version} — généré par outils/construire.py : ne pas modifier à la main. */\n')
        g.write("\n".join(morceaux))
        g.write(f'\nSocle.version = "{version}";\n')
    shutil.copy2(os.path.join(RACINE, "src", "socle.css"), os.path.join(sortie, "socle.css"))
    shutil.copytree(os.path.join(RACINE, "polices"), os.path.join(sortie, "polices"), dirs_exist_ok=True)
    shutil.copy2(os.path.join(RACINE, "VERSION"), os.path.join(sortie, "VERSION"))
    print("Socle", version, "construit dans", sortie)

if __name__ == "__main__":
    construire(sys.argv[1] if len(sys.argv) > 1 else os.path.join(RACINE, "dist"))
