"use strict";
const test = require("node:test"), assert = require("node:assert");
const Jour = require("../src/jour.js");
test("aujourdhui : date locale AAAA-MM-JJ", () => { assert.strictEqual(Jour.aujourdhui(new Date(2026, 11, 5, 23, 59)), "2026-12-05"); });
test("avantDemain : temps jusqu'à minuit", () => {
  assert.strictEqual(Jour.avantDemain(new Date(2026, 11, 5, 16, 48)), "7 h 12");
  assert.strictEqual(Jour.avantDemain(new Date(2026, 11, 5, 23, 40)), "20 min");
  assert.strictEqual(Jour.avantDemain(new Date(2026, 11, 5, 23, 59, 59)), "1 min");
});
test("graine : même texte, même nombre ; dates voisines, nombres différents", () => {
  assert.strictEqual(Jour.graine("2026-12-16"), Jour.graine("2026-12-16"));
  assert.notStrictEqual(Jour.graine("2026-12-16"), Jour.graine("2026-12-17"));
  assert.ok(Number.isInteger(Jour.graine("x")) && Jour.graine("x") >= 0);
});
test("semaine : du lundi au dimanche, y compris à cheval sur deux mois", () => {
  assert.deepStrictEqual(Jour.semaine("2026-12-16"), ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"]);
  assert.strictEqual(Jour.semaine("2026-12-20")[0], "2026-12-14", "le dimanche appartient à la semaine du lundi d'avant");
  assert.deepStrictEqual(Jour.semaine("2026-12-31").slice(0, 1).concat(Jour.semaine("2026-12-31").slice(-1)), ["2026-12-28", "2027-01-03"]);
});
test("serie : jours de suite jusqu'à aujourd'hui (ou hier si pas encore joué aujourd'hui)", () => {
  assert.strictEqual(Jour.serie(["2026-12-14", "2026-12-15", "2026-12-16"], "2026-12-16"), 3);
  assert.strictEqual(Jour.serie(["2026-12-14", "2026-12-15"], "2026-12-16"), 2, "pas encore joué aujourd'hui : la série tient");
  assert.strictEqual(Jour.serie(["2026-12-13", "2026-12-15"], "2026-12-16"), 1);
  assert.strictEqual(Jour.serie(["2026-12-10"], "2026-12-16"), 0);
  assert.strictEqual(Jour.serie([], "2026-12-16"), 0);
});
