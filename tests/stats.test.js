"use strict";
const test = require("node:test"), assert = require("node:assert");
const Stats = require("../src/stats.js");
const J = 864e5, now = Date.UTC(2026, 11, 11, 12);
test("regrouper : la plage garde les parties récentes, moyenne par jour", () => {
  const pts = [{ t: now - 40 * J, v: 10 }, { t: now - 3 * J, v: 4 }, { t: now - 3 * J + 1000, v: 6 }, { t: now - J, v: 2 }];
  assert.strictEqual(Stats.regrouper(pts, "30 j", now).length, 2 + 0, "30 j : 2 jours (40 j exclu)");
  assert.strictEqual(Stats.regrouper(pts, "30 j", now)[0].v, 5);
  assert.strictEqual(Stats.regrouper(pts, "Tout", now).length >= 2, true);
  assert.strictEqual(Stats.regrouper(pts, "7 j", now).length, 2);
});
test("regrouper : 1 j = chaque partie des dernières 24 h, sans moyenne", () => {
  const pts = [{ t: now - 1000, v: 1 }, { t: now - 2000, v: 3 }, { t: now - 2 * J, v: 9 }];
  assert.deepStrictEqual(Stats.regrouper(pts, "1 j", now).map(p => p.v), [3, 1]);
});
