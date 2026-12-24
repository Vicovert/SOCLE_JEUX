// Réunion de l'avancement de deux appareils du même compte (src/synchro.js) : règles pures, sans navigateur.
const test = require("node:test"), assert = require("node:assert");
const Stats = require("../src/stats.js"), S = require("../src/synchro.js");

test("empreinte : même contenu = même empreinte, quel que soit l'ordre des clés ; absent = null", () => {
  assert.strictEqual(S.empreinte({ a: 1, b: { c: [1, 2], d: "x" } }), S.empreinte({ b: { d: "x", c: [1, 2] }, a: 1 }));
  assert.notStrictEqual(S.empreinte({ a: 1 }), S.empreinte({ a: "1" })); assert.notStrictEqual(S.empreinte([1, 2]), S.empreinte([2, 1]));
  assert.strictEqual(S.empreinte(null), S.empreinte(undefined));
});

test("identique : un champ vide (null) vaut un champ absent", () => {
  assert.ok(S.identique({ jeu_config: { a: 1, b: null } }, S.empreintes({ jeu_config: { a: 1 } })));
  assert.ok(S.identique({ jeu_config: {} }, S.empreintes({}))); assert.ok(!S.identique({ jeu_config: { a: 1 } }, S.empreintes({ jeu_config: { a: 2 } })));
  assert.ok(!S.identique({}, S.empreintes({ jeu_config: { a: 2 } })), "un champ supprimé ici est un changement");
});

test("réunir : seul un côté a changé → ce côté ; les deux → le compte ; suppression comprise", () => {
  const base = S.empreintes({ k: { theme: "A", zoom: 1, grille: 4, vieux: 1, autre: 1 } }).k;
  const r = S.reunir({ theme: "B", zoom: 1, grille: 5, autre: 1, neuf: "ici" }, { theme: "A", zoom: 2, grille: 6, vieux: 1, neufCompte: "la" }, base);
  assert.deepStrictEqual(r, { theme: "B", zoom: 2, grille: 6, vieux: null, autre: null, neuf: "ici", neufCompte: "la" });
});

test("réunir : sans dernière synchronisation connue, le compte l'emporte ; champs choisis par le jeu seulement", () => {
  assert.deepStrictEqual(S.reunir({ a: 1, b: 2, prive: 3 }, { a: 9 }, null, ["a", "b"]), { a: 9, b: null });
});

test("parties (statistiques) : réunies, jamais perdues ni comptées deux fois, les plus récentes d'abord", () => {
  const p = (j, x = {}) => Object.assign({ date: `2026-12-${j}T10:00:00.000Z`, tentatives: Number(j) }, x);
  const ici = [p("20"), p("12"), p("10")], la = [p("15", { id: "salon1" }), p("12"), p("10")];
  const r = S.reunir({ parties: ici }, { parties: la }, S.empreintes({ k: { parties: la } }).k).parties;
  assert.deepStrictEqual(r.map(x => x.tentatives), [20, 15, 12, 10]);
  assert.deepStrictEqual(S.reunir({ parties: ici }, {}, null).parties, ici, "compte sans statistiques : celles de l'appareil restent");
  assert.strictEqual(Stats.reunirParties([p("15", { id: "s", points: 3 })], [p("15", { id: "s", points: 3, autre: 1 })]).length, 1, "même identifiant = même partie");
  const beaucoup = n => Array.from({ length: 400 }, (_, i) => ({ date: new Date(1.7e12 + (i * 2 + n) * 1000).toISOString(), i, n })).reverse();
  const m = Stats.reunirParties(beaucoup(0), beaucoup(1)); assert.strictEqual(m.length, 500, "500 au plus"); assert.strictEqual(m[0].i, 399); assert.ok(m[0].date > m[499].date);
});
