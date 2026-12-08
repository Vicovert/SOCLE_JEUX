// Le socle construit s'affiche dans Chrome sans écran : aucun plantage, composants présents, thème appliqué.
const puppeteer = require("puppeteer-core");
const assert = require("node:assert");
const BASE = process.env.SOCLE_SITE || "http://127.0.0.1:8100/";
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const p = await b.newPage(); const erreurs = [];
  p.on("pageerror", e => erreurs.push(String(e))); p.on("console", m => m.type() === "error" && erreurs.push(m.text()));
  await p.setViewport({ width: 390, height: 844 });
  await p.goto(BASE + "demo/composants.html", { waitUntil: "networkidle0" });
  assert.ok(await p.$("button.btn"), "un bouton");
  assert.ok(await p.$(".stepper"), "un stepper");
  assert.ok(await p.$(".rg-seg"), "des segments");
  const fond = await p.evaluate(() => [getComputedStyle(document.documentElement).getPropertyValue("--fond").trim(), Socle.P.fond]);
  assert.ok(fond[0] && fond[0].toLowerCase() === fond[1].toLowerCase(), `--fond ${fond[0]} = P.fond ${fond[1]}`);
  assert.deepStrictEqual(erreurs, [], "erreurs console : " + erreurs.join(" | "));
  await b.close(); console.log("composants : OK");
})().catch(e => { console.error("composants : ÉCHEC", e.message); process.exit(1); });
