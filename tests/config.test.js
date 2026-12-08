const test = require("node:test");
const assert = require("node:assert");

function faux(plein) {
  const m = new Map();
  globalThis.localStorage = { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { if (plein) throw new Error("plein"); m.set(k, v); } };
  return m;
}
function charger() {
  for (const f of ["../src/couleurs.js", "../src/themes.js", "../src/config.js"]) delete require.cache[require.resolve(f)];
  delete globalThis.Socle;
  return require("../src/config.js");
}

test("config_corrompue : JSON cassé donne {}", () => {
  const m = faux(); m.set("socle_config", "{pas du json");
  assert.deepStrictEqual(charger().config.lire(), {});
});
test("maj fusionne les valeurs", () => {
  faux(); const S = charger();
  S.config.maj({ theme: "X" }); S.config.maj({ a: 1 });
  assert.deepStrictEqual(S.config.lire(), { theme: "X", a: 1 });
});
test("configJeu est isolée de socle_config", () => {
  const m = faux(); const S = charger();
  S.configJeu("remomy").maj({ n: 3 });
  assert.deepStrictEqual(S.configJeu("remomy").lire(), { n: 3 });
  assert.deepStrictEqual(S.config.lire(), {});
  assert.ok(m.has("remomy_config"));
});
test("stockage plein : maj ne lève pas", () => {
  faux(true); const S = charger();
  assert.doesNotThrow(() => S.config.maj({ a: 1 }));
});
test("apresMaj reçoit les clés modifiées", () => {
  faux(); const S = charger(); let vu = null;
  S.config.apresMaj(c => { vu = c; });
  S.config.maj({ a: 1, b: 2 });
  assert.deepStrictEqual(vu, ["a", "b"]);
});
test("thème perso incomplet : complété avec le thème par défaut", () => {
  const m = faux();
  m.set("socle_config", JSON.stringify({ theme: "MON", custom_themes: { MON: { bg: "#112233" } } }));
  const S = charger(); require("../src/themes.js");
  const t = S.themePerso("MON");
  assert.strictEqual(t.bg, "#112233");
  assert.ok(t.txt1 || t.accent1, "clés manquantes reprises du thème par défaut");
});
