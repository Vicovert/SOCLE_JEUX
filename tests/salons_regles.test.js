// Modèle de règles d'un jeu (regles/modele_jeu.json via outils/regles_jeu.py) : salons, liste publique, mot de passe, hôte,
// spectateurs, demandes d'entrée. Évalué par la fausse base (vraies expressions). Chaque test part d'une base neuve.
"use strict";
const test = require("node:test"), assert = require("node:assert");
const { execFileSync } = require("child_process");
const path = require("path");
const { creer } = require("./fb/base");
const RACINE = path.join(__dirname, "..");
const regles = (jeu, partie) => JSON.parse(execFileSync("python3", [path.join(RACINE, "outils/regles_jeu.py"), jeu].concat(partie ? ["--partie", partie] : []), { encoding: "utf8" }));
const REGLES = regles("demo");
const SV = { ".sv": "timestamp" };
const neuve = (donnees = {}) => creer({ regles: REGLES, donnees });
const ok = (b, uid, ch, val) => b.ecrire(uid, [[ch.split("/"), val]]).ok;
const salon = (hote = "H", extra = {}) => Object.assign({ status: "waiting", maj: SV, settings: { host_id: hote, version: "1.0" }, players: { [hote]: { name: "HOTE", score: 0, last_seen: SV, arrivee: SV } } }, extra);

test("le bloc ne contient que la clé du jeu, identifiants réservés refusés", () => {
  assert.deepStrictEqual(Object.keys(REGLES.rules), ["demo"]);
  assert.ok(!JSON.stringify(REGLES).includes("__JEU__"));
  for (const j of ["socle", "v7", "lobbies", "Remomy", ""]) assert.throws(() => execFileSync("python3", [path.join(RACINE, "outils/regles_jeu.py"), j], { stdio: "pipe" }));
});

test("création d'un salon : par son hôte seulement, code à 4 chiffres", () => {
  const b = neuve();
  assert.ok(!ok(b, null, "demo/lobbies/1234", salon()), "sans connexion");
  assert.ok(!ok(b, "A", "demo/lobbies/1234", salon("H")), "hôte = un autre");
  assert.ok(!ok(b, "H", "demo/lobbies/12a4", salon()), "code");
  assert.ok(ok(b, "H", "demo/lobbies/1234", salon()));
  assert.ok(!ok(b, "A", "demo/lobbies/1234", salon("A")), "salon existant d'un autre");
  assert.ok(!ok(b, "A", "demo/lobbies/1234/settings/version", "9"), "réglages : hôte seulement");
  assert.ok(ok(b, "H", "demo/lobbies/1234/settings/version", "2"));
  assert.ok(!ok(b, "H", "demo/lobbies/1234/settings", { version: "2" }), "host_id obligatoire");
});

test("entrer : salon public ; salon protégé avec la bonne preuve seulement", () => {
  const b = neuve();
  ok(b, "H", "demo/lobbies/1234", salon());
  assert.ok(ok(b, "A", "demo/lobbies/1234/players/A", { name: "LEA", score: 0, last_seen: SV }));
  assert.ok(!ok(b, "A", "demo/lobbies/1234/players/B", { name: "X" }), "pas pour un autre");
  assert.ok(!ok(b, "B", "demo/lobbies/9999/players/B", { name: "X" }), "salon inexistant");
  assert.ok(b.peutLire("A", ["demo", "lobbies", "1234"]) && !b.peutLire("C", ["demo", "lobbies", "1234"]), "lecture : membres seulement");
  ok(b, "H", "demo/lobbies/5678", salon()); assert.ok(ok(b, "H", "demo/secrets/5678", "abc"));
  assert.ok(!ok(b, "C", "demo/secrets/5678", "zzz"), "secret : hôte seulement");
  assert.ok(!ok(b, "C", "demo/lobbies/5678/players/C", { name: "C" }), "sans preuve");
  assert.ok(!ok(b, "C", "demo/lobbies/5678/players/C", { name: "C", preuve: "faux" }), "mauvaise preuve");
  assert.ok(ok(b, "C", "demo/lobbies/5678/players/C", { name: "C", preuve: "abc" }));
});

test("hôte : relais seulement si l'hôte est inactif ; signe de vie des joueurs", () => {
  const b = neuve(); const t = Date.now();
  b.admin(["demo", "lobbies", "1234"], { status: "waiting", maj: t, settings: { host_id: "H", version: "1" }, players: { H: { name: "H", last_seen: t }, A: { name: "A", last_seen: t } } });
  assert.ok(!ok(b, "A", "demo/lobbies/1234/settings/host_id", "A"), "hôte actif");
  assert.ok(ok(b, "A", "demo/lobbies/1234/maj", SV), "signe de vie d'un joueur");
  assert.ok(!ok(b, "Z", "demo/lobbies/1234/maj", SV), "pas d'un inconnu");
  b.admin(["demo", "lobbies", "1234", "players", "H", "last_seen"], t - 20000);
  assert.ok(ok(b, "A", "demo/lobbies/1234/settings/host_id", "A"), "hôte inactif : relais");
  assert.ok(!ok(b, "Z", "demo/lobbies/1234/settings/host_id", "Z"), "pas un inconnu");
  b.admin(["demo", "lobbies", "1234", "players", "H", "last_seen"], t - 30000);
  assert.ok(ok(b, "A", "demo/lobbies/1234/players/H", null), "joueur parti depuis 25 s : retiré par un autre");
  assert.ok(!ok(b, "H", "demo/lobbies/1234/players/A", null), "joueur actif : pas retiré par un autre");
});

test("spectateurs et demandes d'entrée en cours de partie", () => {
  const b = neuve();
  ok(b, "H", "demo/lobbies/1234", salon("H", { status: "playing" }));
  assert.ok(!ok(b, "S", "demo/lobbies/1234/spectateurs/S", { name: "S" }), "partie en cours : pas d'entrée directe");
  assert.ok(ok(b, "S", "demo/demandes/1234/S", { name: "S", t: SV }), "demande");
  assert.ok(!ok(b, "S", "demo/demandes/1234/S", { name: "S", t: SV, autre: 1 }), "champs connus");
  assert.ok(b.peutLire("H", ["demo", "demandes", "1234"]) && !b.peutLire("S", ["demo", "demandes", "1234"]) && b.peutLire("S", ["demo", "demandes", "1234", "S"]));
  assert.ok(ok(b, "H", "demo/lobbies/1234/spectateurs/S", { name: "S", last_seen: SV }), "l'hôte accepte");
  assert.ok(ok(b, "H", "demo/demandes/1234/S", null), "et efface la demande");
  assert.ok(b.peutLire("S", ["demo", "lobbies", "1234"]), "le spectateur lit le salon");
  ok(b, "H", "demo/lobbies/1234/status", "waiting");
  assert.ok(ok(b, "T", "demo/lobbies/1234/spectateurs/T", { name: "T" }), "salon en attente : spectateur direct");
});

test("données de partie : donnees/<uid> par son joueur ; partie : règles fournies par le jeu", () => {
  const fs = require("fs"), os = require("os"), f = path.join(os.tmpdir(), `partie_${process.pid}.json`);
  fs.writeFileSync(f, JSON.stringify({ coups: { $k: { ".write": "auth != null && data.parent().parent().parent().child('players/' + auth.uid).exists()" } } }));
  const b = creer({ regles: regles("demo", f), donnees: {} }); fs.unlinkSync(f);
  ok(b, "H", "demo/lobbies/1234", salon()); ok(b, "A", "demo/lobbies/1234/players/A", { name: "A" });
  assert.ok(ok(b, "A", "demo/lobbies/1234/donnees/A", { x: 1 }));
  assert.ok(!ok(b, "A", "demo/lobbies/1234/donnees/H", { x: 1 }));
  assert.ok(!ok(b, "Z", "demo/lobbies/1234/donnees/Z", { x: 1 }), "pas membre");
  assert.ok(ok(b, "A", "demo/lobbies/1234/partie/coups/1", "A"), "règle du jeu");
  assert.ok(!ok(b, "Z", "demo/lobbies/1234/partie/coups/2", "Z"));
  assert.ok(!ok(b, "A", "demo/lobbies/1234/partie/autre", 1), "rien d'autre sans règle");
});

test("liste publique : l'hôte la tient à jour ; entrée abandonnée reprise par un autre", () => {
  const b = neuve(); const t = Date.now();
  const idx = { owner: "H", hote: "HOTE", nb: 1, prive: false, visible: true, status: "waiting", version: "1", maj: SV };
  assert.ok(ok(b, "H", "demo/index/1234", idx));
  assert.ok(!ok(b, "A", "demo/index/1234", Object.assign({}, idx, { owner: "A" })), "entrée active d'un autre");
  assert.ok(!ok(b, "H", "demo/index/1234/nb", 9), "8 joueurs au plus");
  assert.ok(!ok(b, "H", "demo/index/1234/autre", 1));
  b.admin(["demo", "index", "1234", "maj"], t - 60000);
  assert.ok(ok(b, "A", "demo/index/1234", Object.assign({}, idx, { owner: "A" })), "abandonnée");
});

test("invitations : écrites par un joueur du salon pour un de ses amis, lues et effacées par l'ami", () => {
  const b = neuve({ socle: { amis: { B: { H: true } } } });
  ok(b, "H", "demo/lobbies/1234", salon()); ok(b, "A", "demo/lobbies/1234/players/A", { name: "A" });
  const inv = (de) => ({ de, pseudo: "HOTE", t: SV });
  assert.ok(ok(b, "H", "demo/invitations/B/1234", inv("H")), "ami, dans le salon");
  assert.ok(!ok(b, "A", "demo/invitations/B/1234", inv("A")), "pas son ami");
  assert.ok(!ok(b, "H", "demo/invitations/B/1234", inv("Z")), "de = un autre");
  assert.ok(!ok(b, "Z", "demo/invitations/B/1234", inv("Z")), "pas dans le salon");
  assert.ok(!ok(b, "H", "demo/invitations/B/9999", inv("H")), "salon inexistant");
  assert.ok(!ok(b, "H", "demo/invitations/B/1234", { de: "H", pseudo: "HOTE" }), "t manquant");
  assert.ok(!ok(b, "H", "demo/invitations/B/1234/autre", 1), "champ inconnu");
  assert.ok(!b.peutLire("A", ["demo", "invitations", "B"]), "lecture : la cible seulement");
  assert.ok(b.peutLire("B", ["demo", "invitations", "B"]));
  assert.ok(ok(b, "B", "demo/invitations/B/1234", null), "la cible efface");
  ok(b, "H", "demo/invitations/B/1234", inv("H"));
  assert.ok(ok(b, "H", "demo/invitations/B/1234", null), "l'auteur efface");
});

test("spectateur : aucune écriture sous donnees ni partie", () => {
  const fs = require("fs"), os = require("os"), f = path.join(os.tmpdir(), "p" + process.pid + ".json");
  fs.writeFileSync(f, JSON.stringify({ coups: { "$n": { ".write": "auth != null && root.child('demo/lobbies/1234/players/' + auth.uid).exists()", ".validate": true } } }));
  const b = creer({ regles: regles("demo", f), donnees: {} }); fs.unlinkSync(f);
  ok(b, "H", "demo/lobbies/1234", salon()); ok(b, "S", "demo/lobbies/1234/spectateurs/S", { name: "S" });
  assert.ok(!ok(b, "S", "demo/lobbies/1234/donnees/S", { x: 1 }));
  assert.ok(!ok(b, "S", "demo/lobbies/1234/partie/coups/1", "S"));
});

test("thème du joueur : une couleur (9 caractères au plus) sous players/<uid>/theme", () => {
  const b = neuve(); ok(b, "H", "demo/lobbies/1234", salon());
  assert.ok(ok(b, "H", "demo/lobbies/1234/players/H/theme/c", "#f6b93b"));
  assert.ok(!ok(b, "H", "demo/lobbies/1234/players/H/theme/c", "#f6b93b0000"), "trop long");
  assert.ok(!ok(b, "H", "demo/lobbies/1234/players/H/theme/c", 5), "pas une chaîne");
});

test("règles du jeu sous players/<uid> et settings (--joueur, --reglages) ; conflit avec le modèle refusé", () => {
  const fs = require("fs"), os = require("os");
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "rj-"));
  const jo = path.join(d, "j.json"), re = path.join(d, "r.json"), mauvais = path.join(d, "m.json");
  fs.writeFileSync(jo, JSON.stringify({ frappe: { ".validate": "newData.isString() && newData.val().length <= 12" } }));
  fs.writeFileSync(re, JSON.stringify({ mode: { ".validate": "newData.isString() && newData.val().length <= 8" } }));
  fs.writeFileSync(mauvais, JSON.stringify({ name: { ".validate": "true" } }));
  const R = JSON.parse(execFileSync("python3", [path.join(RACINE, "outils/regles_jeu.py"), "demo", "--joueur", jo, "--reglages", re], { encoding: "utf8" })).rules;
  const b = creer({ regles: R, donnees: {} });
  ok(b, "H", "demo/lobbies/1234", salon());
  assert.ok(ok(b, "H", "demo/lobbies/1234/players/H/frappe", "abc"));
  assert.ok(!ok(b, "H", "demo/lobbies/1234/players/H/frappe", "x".repeat(13)), "frappe trop longue");
  assert.ok(ok(b, "H", "demo/lobbies/1234/settings/mode", "classique"[0] + "ab"));
  assert.ok(!ok(b, "H", "demo/lobbies/1234/settings/mode", "x".repeat(9)), "réglage trop long");
  assert.ok(ok(b, "H", "demo/lobbies/1234/players/H/name", "NOM"), "règles du modèle gardées");
  assert.throws(() => execFileSync("python3", [path.join(RACINE, "outils/regles_jeu.py"), "demo", "--joueur", mauvais], { stdio: "pipe" }));
});

test("chat de salon : écrit par un joueur du salon (pas un spectateur, pas un inconnu), message au format, jamais réécrit", () => {
  const b = neuve({ demo: { lobbies: { 1234: salon("H", { players: { H: { name: "HOTE", score: 0, last_seen: SV, arrivee: SV }, A: { name: "A", score: 0, last_seen: SV, arrivee: SV } }, spectateurs: { S: { name: "S", last_seen: SV, arrivee: SV } } }) } } });
  const M = (uid, extra = {}) => Object.assign({ uid, pseudo: "Moi", texte: "Salut", t: SV }, extra);
  assert.ok(ok(b, "A", "demo/lobbies/1234/chat/m1", M("A")), "joueur");
  assert.ok(ok(b, "H", "demo/lobbies/1234/chat/m2", M("H")), "hôte");
  assert.ok(!ok(b, "S", "demo/lobbies/1234/chat/m3", M("S")), "spectateur : lecture seule");
  assert.ok(!ok(b, "X", "demo/lobbies/1234/chat/m4", M("X")), "inconnu");
  assert.ok(!ok(b, "A", "demo/lobbies/1234/chat/m5", M("H")), "au nom d'un autre");
  assert.ok(!ok(b, "A", "demo/lobbies/1234/chat/m6", M("A", { texte: "" })), "vide");
  assert.ok(!ok(b, "A", "demo/lobbies/1234/chat/m7", M("A", { texte: "x".repeat(121) })), "trop long");
  assert.ok(ok(b, "A", "demo/lobbies/1234/chat/m8", M("A", { texte: "x".repeat(120) })), "120 caractères");
  assert.ok(!ok(b, "A", "demo/lobbies/1234/chat/m9", M("A", { pseudo: "p".repeat(31) })), "pseudo trop long");
  assert.ok(!ok(b, "A", "demo/lobbies/1234/chat/m10", M("A", { t: 1 + 4000000000000 })), "heure du futur");
  assert.ok(!ok(b, "A", "demo/lobbies/1234/chat/m11", M("A", { x: 1 })), "champ inconnu");
  assert.ok(!ok(b, "A", "demo/lobbies/1234/chat/m1", M("A", { texte: "autre" })), "pas de réécriture");
  assert.ok(ok(b, "A", "demo/lobbies/1234/chat/m1", null), "un joueur peut effacer les plus vieux");
  assert.ok(!ok(b, "S", "demo/lobbies/1234/chat/m2", null), "pas un spectateur");
  assert.ok(b.peutLire("A", ["demo", "lobbies", "1234", "chat"]) && b.peutLire("S", ["demo", "lobbies", "1234", "chat"]), "joueurs et spectateurs lisent");
  assert.ok(!b.peutLire("X", ["demo", "lobbies", "1234", "chat"]), "pas un inconnu");
});
