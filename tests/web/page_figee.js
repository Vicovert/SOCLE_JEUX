// Page figée derrière une fenêtre ou un tiroir (SMOUT 11.21) sans remonter en haut : ouvrir le résumé d'une partie depuis le bas d'une page longue
// ne doit pas faire perdre la position de défilement (bug : html { overflow: hidden } faisait de body le conteneur défilant).
const puppeteer = require("puppeteer-core");
const assert = require("node:assert");
const BASE = process.env.SOCLE_SITE || "http://127.0.0.1:8100/";
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const p = await b.newPage(); await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await p.goto(BASE + "demo/index.html?test=1", { waitUntil: "networkidle0" });
  await p.evaluate(() => { const g = document.createElement("div"); g.style.cssText = "height:3000px;flex:none"; g.id = "haut"; (document.querySelector("#app > *") || document.body).append(g); });
  await p.evaluate(() => window.scrollTo(0, 1200)); await sleep(200);
  const avant = await p.evaluate(() => scrollY); assert.ok(avant > 500, "page défilée avant : " + avant);
  for (const [nom, ouvrir] of [["fenêtre", () => { const { h, superposition } = Socle.dom; const o = superposition(h("div", {}, "Résumé"), 400); o.montrer(); return o; }],
                                ["tiroir", () => { const t = document.createElement("div"); t.className = "tiroir"; t.textContent = "Tiroir"; document.body.append(t); return t; }]]) {
    await p.evaluate(ouvrir); await sleep(300);
    assert.strictEqual(await p.evaluate(() => scrollY), avant, nom + " ouverte : la page ne remonte pas");
    assert.ok(await p.evaluate(() => getComputedStyle(document.body).overflow === "hidden" || getComputedStyle(document.documentElement).overflow === "hidden"), nom + " : page figée");
    await p.evaluate(() => document.querySelectorAll(".voile, .tiroir").forEach(x => x.remove())); await sleep(200);
    assert.strictEqual(await p.evaluate(() => scrollY), avant, nom + " fermée : même position");
  }
  console.log("page figée : OK (la position de défilement est gardée)");
  await b.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
