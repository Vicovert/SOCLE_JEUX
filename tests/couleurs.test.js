const test = require("node:test");
const assert = require("node:assert");
const Socle = require("../src/couleurs.js");
require("../src/themes.js");

test("rapport blanc/noir vaut 21", () => {
  assert.ok(Math.abs(Socle.couleurs.rapport("#ffffff", "#000000") - 21) < 0.01);
});
test("40 thèmes et thème par défaut présent", () => {
  assert.strictEqual(Object.keys(Socle.THEMES).length, 40);
  assert.ok(Socle.THEMES[Socle.THEME_DEFAUT]);
});
test("palette lisible sur tous les thèmes", () => {
  for (const [nom, t] of Object.entries(Socle.THEMES)) {
    const P = Socle.couleurs.calculerPalette(t);
    for (const k of ["texte", "texte2", "mal_t", "bien_t", "accent_t"])
      for (const f of [P.fond, P.panneau, P.tuile])
        assert.ok(Socle.couleurs.rapport(P[k], f) >= 3, `${nom} ${k}`);
  }
});
