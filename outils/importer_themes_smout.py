"""Génère src/themes.js depuis la copie de lecture de SMOUT (jamais modifiée).
Usage : python3 outils/importer_themes_smout.py /home/user/vicovert/smout"""
import ast, json, os, sys

def valeur_ast(fichier, nom):
    arbre = ast.parse(open(fichier, encoding="utf-8").read())
    for n in arbre.body:
        if isinstance(n, ast.Assign) and any(getattr(t, "id", None) == nom for t in n.targets):
            return ast.literal_eval(n.value)
    raise KeyError(nom)

def main(smout):
    f = os.path.join(smout, "donnees_jeu.py")
    d = {
        "THEMES": valeur_ast(f, "THEMES"),
        "THEME_DEFAUT": valeur_ast(f, "THEME_PAR_DEFAUT"),
        "CATEGORIES": valeur_ast(f, "THEMES_CAT_LIB"),
        "ORDRE_CATEGORIES": valeur_ast(f, "ORDRE_CATEGORIES"),
        "NOMS_THEMES": valeur_ast(f, "NOMS_THEMES"),
    }
    sortie = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "src", "themes.js")
    with open(sortie, "w", encoding="utf-8") as g:
        g.write("// Généré depuis SMOUT (outils/importer_themes_smout.py) : ne pas modifier à la main.\n")
        g.write('var Socle = globalThis.Socle = globalThis.Socle || {};\n')
        for k, v in d.items():
            g.write(f"Socle.{k} = {json.dumps(v, ensure_ascii=False)};\n")
        g.write('if (typeof module !== "undefined") module.exports = Socle;\n')
    print("src/themes.js :", len(d["THEMES"]), "thèmes, défaut", d["THEME_DEFAUT"])

if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "/home/user/vicovert/smout")
