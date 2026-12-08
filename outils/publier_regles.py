"""Publie les règles du socle dans Firebase (Realtime Database), depuis GitHub Actions, EN FUSION.
La base smout-multi est partagée avec SMOUT et REMOMY : il n'y a qu'un fichier de règles en ligne, donc ce script
ne remplace que les dossier racine du socle (DOSSIERS_SOCLE) et garde tous les autres tels qu'ils sont en ligne.
La clé du compte de service est dans le secret GitHub FIREBASE_SA : jamais dans le dépôt ni dans une conversation.
Usage : FIREBASE_SA='{...}' python outils/publier_regles.py"""
import json, os, sys

BASE = "https://smout-multi-default-rtdb.europe-west1.firebasedatabase.app"
RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOSSIERS_SOCLE = ("socle",)  # le seul dossier racine qui appartient au socle (règles et données)


def fusionner(depot, en_ligne):
    """Règles à publier : celles du dépôt pour DOSSIERS_SOCLE, celles de la ligne pour tout le reste. Lève ValueError si le dépôt sort de son périmètre."""
    r_depot = depot.get("rules")
    if not isinstance(r_depot, dict): raise ValueError("database.rules.json : clé « rules » absente.")
    hors = sorted(k for k in r_depot if k not in DOSSIERS_SOCLE)
    if hors: raise ValueError(f"database.rules.json contient des clés qui ne sont pas au socle ({', '.join(hors)}) : refus de publier (le socle ne gère que {', '.join(DOSSIERS_SOCLE)}).")
    r_ligne = en_ligne.get("rules")
    if not isinstance(r_ligne, dict): raise ValueError("règles en ligne illisibles (pas de clé « rules ») : rien n'est publié.")
    fusion = {k: v for k, v in r_ligne.items() if k not in DOSSIERS_SOCLE}
    fusion.update({k: v for k, v in r_depot.items() if k in DOSSIERS_SOCLE})
    return {"rules": fusion}


def verifier(depot, avant, apres):
    """Dossier du socle identique au dépôt, autres dossiers identiques à ce qui était en ligne avant. Renvoie la liste des problèmes."""
    pb, ra, rd = [], apres.get("rules", {}), depot["rules"]
    for k in DOSSIERS_SOCLE:
        if ra.get(k) != rd.get(k): pb.append(f"dossier du socle « {k} » différent du dépôt")
    for k in set(avant["rules"]) | set(ra):
        if k not in DOSSIERS_SOCLE and ra.get(k) != avant["rules"].get(k): pb.append(f"dossier « {k} » (pas au socle) modifié")
    return pb


def main():
    import requests
    from google.oauth2 import service_account
    from google.auth.transport.requests import Request
    cle = os.environ.get("FIREBASE_SA", "").strip()
    if not cle:
        sys.exit("Secret FIREBASE_SA absent : ajoute la clé du compte de service dans les secrets du dépôt (voir CLAUDE.md).")
    depot = json.loads(open(os.path.join(RACINE, "database.rules.json"), encoding="utf-8").read())  # refuse un fichier mal formé avant d'envoyer quoi que ce soit
    cred = service_account.Credentials.from_service_account_info(json.loads(cle), scopes=[
        "https://www.googleapis.com/auth/firebase.database", "https://www.googleapis.com/auth/userinfo.email"])
    cred.refresh(Request())
    h = {"Authorization": f"Bearer {cred.token}"}
    lu = requests.get(f"{BASE}/.settings/rules.json", headers=h, timeout=30)
    if lu.status_code != 200: sys.exit(f"Lecture des règles en ligne impossible ({lu.status_code}) : rien n'est publié (jamais de remplacement complet).")
    try: avant = json.loads(lu.text); fusion = fusionner(depot, avant)
    except ValueError as e: sys.exit(str(e))
    print("En ligne avant :", ", ".join(sorted(avant["rules"])), "| publié :", ", ".join(sorted(fusion["rules"])))
    r = requests.put(f"{BASE}/.settings/rules.json", headers=h, data=json.dumps(fusion, ensure_ascii=False).encode("utf-8"), timeout=30)
    print("Publication :", r.status_code, r.text[:300])
    if r.status_code != 200: sys.exit(1)
    rel = requests.get(f"{BASE}/.settings/rules.json", headers=h, timeout=30)
    if rel.status_code != 200: sys.exit(f"Vérification impossible : relecture refusée ({rel.status_code}).")
    pb = verifier(depot, avant, json.loads(rel.text))
    if pb: sys.exit("Vérification : " + " ; ".join(pb))
    print("Règles du socle publiées et vérifiées (autres dossiers intacts :", ", ".join(sorted(k for k in avant["rules"] if k not in DOSSIERS_SOCLE)) or "aucun", ")")


if __name__ == "__main__": main()
