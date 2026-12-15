// Serveur de notifications (serveur/notifs/worker.js) : choix des abonnements à prévenir.
"use strict";
const test = require("node:test"), assert = require("node:assert");
const charger = () => import("../serveur/notifs/worker.js").then(m => m._tests);
const push = { abos: {
  a: { e: "https://x/1", j: "smout", d: "tel", t: 100 }, b: { e: "https://x/2", j: "remomy", d: "tel", t: 200 },
  c: { e: "https://x/3", j: "smout", d: "pc", t: 50 }, z: { e: "https://x/4", j: "inconnu", d: "pc", t: 999 } } };
test("invitation : seulement les abonnements du jeu du salon", async () => {
  const { choisir } = await charger();
  assert.deepStrictEqual(choisir(push, "smout").map(x => x[0]).sort(), ["a", "c"]);
});
test("ami / accepte : un seul abonnement par appareil (le plus récent), jeux inconnus ignorés", async () => {
  const { choisir } = await charger();
  assert.deepStrictEqual(choisir(push, null).map(x => x[0]).sort(), ["b", "c"]);
});
