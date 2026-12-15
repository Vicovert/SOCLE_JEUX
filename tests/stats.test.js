"use strict";
const test = require("node:test"), assert = require("node:assert");
const Stats = require("../src/stats.js");
const J = 864e5, now = Date.UTC(2026, 11, 11, 12);
test("regrouper : la plage garde les parties récentes, une partie = un point à tous les zooms", () => {
  const pts = [{ t: now - 40 * J, v: 10 }, { t: now - 3 * J, v: 4 }, { t: now - 3 * J + 1000, v: 6 }, { t: now - J, v: 2 }];
  for (const [plage, n] of [["7 j", 3], ["30 j", 3], ["90 j", 4], ["1 an", 4], ["Tout", 4]]) {
    const r = Stats.regrouper(pts, plage, now);
    assert.strictEqual(r.length, n, plage + " : " + n + " parties");
    assert.ok(r.every(p => p.n === 1), plage + " : jamais de moyenne");
  }
  assert.deepStrictEqual(Stats.regrouper(pts, "30 j", now).map(p => p.v), [4, 6, 2]);
});
test("regrouper : 1 j = chaque partie des dernières 24 h, sans moyenne", () => {
  const pts = [{ t: now - 1000, v: 1 }, { t: now - 2000, v: 3 }, { t: now - 2 * J, v: 9 }];
  assert.deepStrictEqual(Stats.regrouper(pts, "1 j", now).map(p => p.v), [3, 1]);
});
