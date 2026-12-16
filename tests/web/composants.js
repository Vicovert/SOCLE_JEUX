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
  // classement commun : 7 joueurs, ma ligne surlignée, 5 lignes visibles puis défilement, pastilles de série et de coupes, place de la semaine dernière, bloc « Semaine dernière »
  const cl = await p.evaluate(() => {
    const l = Array.from({ length: 7 }, (_, i) => ({ rang: i + 1, ouvrir: i === 1 ? () => { window.__ouvert = "Joueur1"; } : null, pseudo: "Joueur" + i, det: "Aujourd'hui : 0 erreur", detTon: i ? null : "ok", moi: i === 2,
      badges: i < 2 ? [{ classe: "flamme", texte: "🔥 " + (i + 3) }, ...(i === 0 ? [{ classe: "coupe", texte: "🏆 2", titre: "Semaines gagnées" }] : [])] : [],
      cellules: [{ texte: i === 0 ? "1er" : i === 1 ? "2e" : "–", medaille: i === 0 ? "🥇" : "", brut: true }, { texte: String(5 - i), ton: "serie" }, { texte: "0," + i, ton: i ? "pas" : "ok" }, { texte: "0:5" + i, ton: "temps" }] }));
    const b = Socle.classement({ titre: "Classement de la semaine", colonnes: ["Sem. dernière", "Jours", "Erreurs moy.", "Temps moy."], lignes: l,
      precedent: { titre: "Semaine dernière", podium: ["🥇 Joueur0", "🥈 Joueur1", "🥉 Joueur2"], moi: "2e" } }); document.body.append(b);
    return new Promise(r => setTimeout(() => r({ lignes: b.querySelectorAll(".cl-l").length, moi: b.querySelectorAll(".cl-l.moi").length, tetes: b.querySelectorAll(".cl-tete .cl-col").length,
      h: b.querySelector(".cl-corps").style.maxHeight, titre: b.querySelector(".tt").textContent, flammes: b.querySelectorAll(".cl-l .n .flamme").length, coupes: b.querySelectorAll(".cl-l .n .coupe").length,
      prec: (b.querySelector(".cl-prec") || {}).textContent || "", med: b.querySelectorAll(".cl-col .med").length, detOk: b.querySelectorAll(".det.j-ok").length, ouvrables: b.querySelectorAll(".cl-l.ouvrable").length, clic: (() => { b.querySelectorAll(".cl-l")[1].click(); return window.__ouvert; })() }), 600));
  });
  assert.deepStrictEqual([cl.lignes, cl.moi, cl.tetes, cl.titre], [7, 1, 4, "Classement de la semaine"], "classement : lignes, ma ligne, colonnes, titre");
  assert.deepStrictEqual([cl.ouvrables, cl.clic], [1, "Joueur1"], "classement : ligne ouvrable (fiche du joueur)");
  assert.ok(parseInt(cl.h) > 0, "classement : hauteur limitée à 5 lignes (" + cl.h + ")");
  assert.deepStrictEqual([cl.flammes, cl.coupes, cl.med, cl.detOk], [2, 1, 1, 1], "classement : flammes, coupes, médaille, détail coloré");
  assert.ok(cl.prec.includes("Semaine dernière") && cl.prec.includes("Joueur0") && cl.prec.includes("2e"), "classement : bloc de la semaine dernière : " + cl.prec);
  assert.deepStrictEqual(erreurs, [], "erreurs console : " + erreurs.join(" | "));
  await b.close(); console.log("composants : OK");
})().catch(e => { console.error("composants : ÉCHEC", e.message); process.exit(1); });
