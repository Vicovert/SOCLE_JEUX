"""Publication des règles en fusion (outils/publier_regles.py) : le socle ne touche que /socle."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "outils"))
import publier_regles as P
n = ko = 0
def ok(nom, c):
    global n, ko; n += 1
    if not c: ko += 1; print("ÉCHEC", nom)
    else: print("OK   ", nom)
depot = {"rules": {"socle": {"b": 2}}}
ligne = {"rules": {"lobbies": {"vieux": 1}, "v7": {"vieux": 1}, "remomy": {"x": 1}, "socle": {"y": 2}, "autre": {"z": 3}}}
f = P.fusionner(depot, ligne)
ok("dossier du socle pris dans le dépôt", all(f["rules"][k] == depot["rules"][k] for k in P.DOSSIERS_SOCLE))
ok("autres dossiers gardés (même inconnus)", all(f["rules"][k] == ligne["rules"][k] for k in ("lobbies", "v7", "remomy", "autre")))
ok("rien d'autre", set(f["rules"]) == {"lobbies", "v7", "remomy", "socle", "autre"})
ok("fusion vérifiée sans problème", P.verifier(depot, ligne, f) == [])
ok("règle en ligne d'un autre dossier modifiée : détectée", P.verifier(depot, ligne, {"rules": {**f["rules"], "v7": {}}}) != [])
ok("dossier du socle différent : détecté", P.verifier(depot, ligne, {"rules": {**f["rules"], "socle": {}}}) != [])
ok("dossier supprimé en ligne : détecté", P.verifier(depot, ligne, {"rules": {k: v for k, v in f["rules"].items() if k != "remomy"}}) != [])
for nom, d in [("clé hors périmètre dans le dépôt refusée", {"rules": {**depot["rules"], "v7": {}}}), ("dépôt sans « rules » refusé", {})]:
    try: P.fusionner(d, ligne); ok(nom, False)
    except ValueError: ok(nom, True)
try: P.fusionner(depot, {}); ok("règles en ligne illisibles : refus", False)
except ValueError: ok("règles en ligne illisibles : refus", True)
import regles_jeu as G
b = G.bloc("essai", racine={"jour": {"$d": {".read": "auth != null"}}})
ok("racine : règles propres au jeu ajoutées sous /<jeu>", b["jour"]["$d"][".read"] == "auth != null" and "lobbies" in b)
try: G.bloc("essai", racine={"lobbies": "x"}); ok("racine : conflit avec le modèle refusé", False)
except ValueError: ok("racine : conflit avec le modèle refusé", True)
print(f"{n - ko}/{n} conformes"); sys.exit(1 if ko else 0)
