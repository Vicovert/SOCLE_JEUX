// Règles de /socle (database.rules.json), évaluées par la fausse base (tests/fb/base.js), avec un extrait des règles de SMOUT (/v7)
// pour la reprise des comptes. Chaque test part d'une base neuve.
"use strict";
const test = require("node:test"), assert = require("node:assert");
const { creer } = require("./fb/base");
const socle = require("../database.rules.json"), v7 = require("./fb/regles_v7_extrait.json");
const REGLES = { rules: Object.assign({}, v7.rules, socle.rules) };
const SV = { ".sv": "timestamp" };
const neuve = (donnees = {}) => creer({ regles: REGLES, donnees });
const ok = (b, uid, ch, val) => b.ecrire(uid, [[ch.split("/"), val]]).ok;

test("le dépôt ne publie que la clé socle", () => assert.deepStrictEqual(Object.keys(socle.rules), ["socle"]));

test("pseudos : libre, pris, pris dans SMOUT par un autre, à soi dans SMOUT", () => {
  const b = neuve({ v7: { pseudos: { ZOE: "Z", MOI: "A" } } });
  assert.ok(ok(b, "A", "socle/pseudos/LEA", "A"));
  assert.ok(!ok(b, "B", "socle/pseudos/LEA", "B"), "déjà pris");
  assert.ok(!ok(b, "A", "socle/pseudos/ZOE", "A"), "pris dans SMOUT par un autre");
  assert.ok(ok(b, "A", "socle/pseudos/MOI", "A"), "à soi dans SMOUT");
  assert.ok(!ok(b, null, "socle/pseudos/ANO", "x"), "sans connexion");
  assert.ok(!ok(b, "B", "socle/pseudos/LEA", null), "libérer le pseudo d'un autre");
  assert.ok(ok(b, "A", "socle/pseudos/LEA", null), "libérer le sien");
  assert.ok(!ok(b, "A", "socle/pseudos/TROPLONGPSEUDO", "A"), "plus de 10 caractères");
  assert.ok(b.peutLire("B", ["socle", "pseudos"]) && !b.peutLire(null, ["socle", "pseudos"]));
});

test("codes amis : format, unicité, réservés dans SMOUT", () => {
  const b = neuve({ v7: { codes_amis: { ABCDEF: "Z", MONCOD: "A" } } });
  assert.ok(ok(b, "A", "socle/codes_amis/XYZ234", "A"));
  assert.ok(!ok(b, "B", "socle/codes_amis/XYZ234", "B"));
  assert.ok(!ok(b, "A", "socle/codes_amis/ABCDEF", "A"), "pris dans SMOUT");
  assert.ok(ok(b, "A", "socle/codes_amis/MONCOD", "A"), "le sien dans SMOUT");
  assert.ok(!ok(b, "A", "socle/codes_amis/abc123", "A"), "format");
  assert.ok(!ok(b, "A", "socle/codes_amis/XYZ10O", "A"), "0, 1 et O exclus");
});

test("profils : le sien seulement, champs connus", () => {
  const b = neuve();
  assert.ok(ok(b, "A", "socle/profils/A", { pseudo: "LEA", code: "XYZ234", vu: SV, cree: SV, jeu: "remomy", salon: "" }));
  assert.ok(!ok(b, "B", "socle/profils/A/pseudo", "X"));
  assert.ok(!ok(b, "A", "socle/profils/A/autre", 1), "champ inconnu");
  assert.ok(!ok(b, "A", "socle/profils/A/jeu", "Remomy!"), "id de jeu");
  assert.ok(!ok(b, "A", "socle/profils/A/vu", Date.now() + 60000), "heure dans le futur");
  assert.ok(b.peutLire("B", ["socle", "profils", "A"]) && !b.peutLire(null, ["socle", "profils", "A"]));
});

test("amis : demande, acceptation, retrait (comme SMOUT)", () => {
  const b = neuve();
  assert.ok(!ok(b, "A", "socle/amis/A/B", true), "s'ajouter un ami sans demande");
  assert.ok(!ok(b, "C", "socle/amis/A/C", true), "s'ajouter chez un autre");
  assert.ok(ok(b, "B", "socle/amis_demandes/A/B", { pseudo: "BOB", t: SV }), "B demande A");
  assert.ok(!ok(b, "C", "socle/amis_demandes/A/B", { pseudo: "BOB", t: SV }), "demande au nom d'un autre");
  assert.ok(!ok(b, "B", "socle/amis_demandes/B/B", { pseudo: "BOB", t: SV }), "à soi-même");
  assert.ok(b.peutLire("A", ["socle", "amis_demandes", "A"]) && !b.peutLire("C", ["socle", "amis_demandes", "A"]));
  assert.ok(ok(b, "A", "socle/amis/A/B", true), "A accepte : sa liste");
  assert.ok(ok(b, "A", "socle/amis/B/A", true), "A accepte : la liste de B");
  assert.ok(ok(b, "A", "socle/amis_demandes/A/B", null), "A efface la demande");
  assert.ok(!ok(b, "B", "socle/amis_demandes/A/B", { pseudo: "BOB", t: SV }), "plus de demande entre amis");
  assert.ok(b.peutLire("A", ["socle", "amis", "A"]) && !b.peutLire("B", ["socle", "amis", "A"]));
  assert.ok(ok(b, "B", "socle/amis/B/A", null) && ok(b, "B", "socle/amis/A/B", null), "retrait des deux côtés");
  assert.ok(!ok(b, "A", "socle/amis/A/B", true), "plus de raison d'être ami");
});

test("reprise de SMOUT : amis et demandes de /v7, jamais d'écriture sous /v7", () => {
  const b = neuve({ v7: { amis: { A: { B: true } }, amis_demandes: { A: { C: { pseudo: "CAM", t: 1 } } } } });
  assert.ok(ok(b, "A", "socle/amis/A/B", true), "ami dans SMOUT");
  assert.ok(!ok(b, "A", "socle/amis/A/D", true), "pas ami dans SMOUT");
  assert.ok(ok(b, "A", "socle/amis_demandes/A/C", { pseudo: "CAM", t: 1 }), "demande reçue dans SMOUT");
  assert.ok(!ok(b, "A", "socle/amis_demandes/A/D", { pseudo: "DAN", t: 1 }), "demande inventée");
  assert.ok(ok(b, "B", "socle/amis/B/A", true), "l'autre côté, quand B reprend ses amis");
});

test("comptes : avancement de chaque jeu, lisible par son seul propriétaire", () => {
  const b = neuve();
  assert.ok(ok(b, "A", "socle/comptes/A/remomy", { maj: SV, donnees: "{}" }));
  assert.ok(!ok(b, "A", "socle/comptes/A/remomy", { maj: SV }), "données manquantes");
  assert.ok(!ok(b, "A", "socle/comptes/A/Jeu!", { maj: SV, donnees: "{}" }), "id de jeu");
  assert.ok(!ok(b, "B", "socle/comptes/A/remomy", { maj: SV, donnees: "{}" }));
  assert.ok(b.peutLire("A", ["socle", "comptes", "A"]) && !b.peutLire("B", ["socle", "comptes", "A"]));
});

test("horloge : sa propre heure", () => {
  const b = neuve();
  assert.ok(ok(b, "A", "socle/horloge/A", SV));
  assert.ok(!ok(b, "B", "socle/horloge/A", SV));
});

test("notifications : abonnements et préférences du joueur seulement, serveur illisible", () => {
  const b = neuve();
  const abo = { e: "https://fcm.googleapis.com/x", k: "cle", a: "auth", j: "remomy", d: "p123", t: SV };
  assert.ok(ok(b, "A", "socle/push/A/abos/a1", abo));
  assert.ok(!ok(b, "B", "socle/push/A/abos/a1", abo), "abonnement d'un autre");
  assert.ok(!ok(b, "A", "socle/push/A/abos/a2", Object.assign({}, abo, { j: undefined })), "jeu manquant");
  assert.ok(!ok(b, "A", "socle/push/A/abos/a3", Object.assign({}, abo, { e: "http://x" })), "adresse non https");
  assert.ok(ok(b, "A", "socle/push/A/prefs", { ami: false, rappel_smout: true, heure: 19, fuseau: "Europe/Paris" }));
  assert.ok(!ok(b, "A", "socle/push/A/prefs/ami", "oui"), "préférence non booléenne");
  assert.ok(!ok(b, "A", "socle/push/A/prefs/heure", 30), "heure impossible");
  assert.ok(ok(b, "A", "socle/push/A/joue/smout", { date: "2026-12-15", serie: 3 }));
  assert.ok(!ok(b, "A", "socle/push/A/autre", 1), "clé inconnue");
  assert.ok(b.peutLire("A", ["socle", "push", "A"]) && !b.peutLire("B", ["socle", "push", "A"]));
  assert.ok(!b.peutLire("A", ["socle", "serveur"]) && !ok(b, "A", "socle/serveur/vapid", { d: "x" }), "serveur interdit aux joueurs");
});
