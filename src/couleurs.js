/* Socle — couleurs, lisibilité et palette d'un thème (repris de web/smout.js de SMOUT : calculs identiques). */
"use strict";
var Socle = globalThis.Socle = globalThis.Socle || {};
(function () {
const hexRgb = h => { h = h.replace("#", ""); return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)); };
const rgbHex = c => "#" + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
function melanger(a, b, t) { try { const x = hexRgb(a), y = hexRgb(b); return rgbHex(x.map((v, i) => v + (y[i] - v) * t)); } catch (e) { return a; } }
function luminance(h) { const [r, g, b] = hexRgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; }
// 9.22 : lisibilité (WCAG). rapport(a, b) : de 1 (identiques) à 21 ; contraste(fond) : la couleur de texte (claire ou foncée) qui se détache le mieux de ce fond ;
// lisible(couleur, fonds) : la couleur (même teinte) assombrie ou éclaircie juste ce qu'il faut pour se lire sur tous ces fonds (identique à design.py)
function luminanceRel(h) { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; const [r, g, b] = hexRgb(h); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); }
function rapport(a, b) { const x = luminanceRel(a), y = luminanceRel(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
const contraste = (h, clair = "#ffffff", fonce = "#16130a") => rapport(h, fonce) > rapport(h, clair) ? fonce : clair;
function lisible(c, fonds, mini = 5) {
  const bon = x => fonds.every(f => rapport(x, f) >= mini);
  if (bon(c)) return c;
  const [h, l, s] = rgbToHls(...hexRgb(c).map(v => v / 255)); let meilleur = null, ecart = 9;
  for (const sens of [1, -1]) {
    let ll = l;
    for (let i = 0; i < 50; i++) {
      ll = Math.max(0, Math.min(1, ll + sens * 0.02)); const x = rgbHex(hlsToRgb(h, ll, s).map(v => v * 255));
      if (bon(x)) { if (Math.abs(ll - l) < ecart) { ecart = Math.abs(ll - l); meilleur = x; } break; }
      if (ll <= 0 || ll >= 1) break;
    }
  }
  if (meilleur) return meilleur;
  return fonds.reduce((acc, f) => acc + luminanceRel(f), 0) / fonds.length > 0.3 ? "#000000" : "#ffffff";
}
function rgbToHls(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mn + mx) / 2;
  if (mn === mx) return [0, l, 0];
  const s = l <= 0.5 ? (mx - mn) / (mx + mn) : (mx - mn) / (2 - mx - mn);
  const rc = (mx - r) / (mx - mn), gc = (mx - g) / (mx - mn), bc = (mx - b) / (mx - mn);
  let h = r === mx ? bc - gc : g === mx ? 2 + rc - bc : 4 + gc - rc;
  h = ((h / 6) % 1 + 1) % 1; return [h, l, s];
}
function hlsToRgb(h, l, s) {
  if (s === 0) return [l, l, l];
  const m2 = l <= 0.5 ? l * (1 + s) : l + s - l * s, m1 = 2 * l - m2;
  const v = hue => { hue = ((hue % 1) + 1) % 1; if (hue < 1 / 6) return m1 + (m2 - m1) * hue * 6; if (hue < 0.5) return m2; if (hue < 2 / 3) return m1 + (m2 - m1) * (2 / 3 - hue) * 6; return m1; };
  return [v(h + 1 / 3), v(h), v(h - 1 / 3)];
}
function eclaircir(h, f) {
  const [r, g, b] = hexRgb(h).map(v => v / 255); let [hh, l, s] = rgbToHls(r, g, b);
  l = Math.max(0, Math.min(1, f < 1 ? l * f : l + (1 - l) * (f - 1)));
  return rgbHex(hlsToRgb(hh, l, s).map(v => v * 255));
}
function calculerPalette(t) {
  const fond = t.bg; let texte = t.txt1 || "#EAF0FF";
  if (Math.abs(luminance(texte) - luminance(fond)) < 0.35) texte = luminance(fond) < 0.5 ? "#EAF0FF" : "#1b1a22";
  const sombre = luminance(fond) < 0.5;
  const p = { fond, texte, panneau: t.panel || melanger(fond, texte, 0.06), tuile: t.tuile || melanger(fond, texte, 0.12),
    vide: t.vide || melanger(fond, texte, 0.035), bordure: t.bordure || melanger(fond, texte, 0.24),
    bien: t.accent1, mal: t.accent2, absent: t.muted || melanger(fond, texte, 0.06), accent: t.btn1 || t.accent2 };
  const t2 = t.txt3;
  p.texte2 = t2 && Math.abs(luminance(t2) - luminance(fond)) > 0.25 ? t2 : melanger(texte, fond, 0.35);
  if (Math.abs(luminance(p.absent) - luminance(fond)) > 0.35) p.absent = melanger(fond, texte, 0.07);
  p.texte_absent = melanger(p.absent, texte, 0.38);
  p.sur_accent = contraste(p.accent); p.sur_bien = contraste(p.bien); p.sur_mal = contraste(p.mal);
  p.danger = sombre ? "#F28B8B" : "#B42318"; p.succes = sombre ? "#4ADE80" : "#15803D";
  p.ombre_bien = eclaircir(p.bien, 0.72); p.ombre_mal = eclaircir(p.mal, 0.72);
  p.survol = melanger(p.panneau, texte, 0.06); p.sombre = sombre;
  p.valider = couleurValider(p); p.sur_valider = contraste(p.valider);
  // 9.22 : variantes « texte » des couleurs du thème (même teinte, juste assez sombre ou claire pour se lire sur le fond, les panneaux et les tuiles)
  const fonds = [p.fond, p.panneau, p.tuile];
  p.texte2 = lisible(p.texte2, fonds, 4.5);
  p.mal_t = lisible(p.mal, fonds); p.bien_t = lisible(p.bien, fonds); p.accent_t = lisible(p.accent, fonds); p.bleu_t = lisible("#4CC9F0", fonds);
  p.texte_absent_t = lisible(p.texte_absent, fonds, 3);
  p.texte_absent = lisible(p.texte_absent, [p.absent, p.vide], 3.2);  // lettre d'une tuile « absent » ou « vide » lisible sur sa tuile
  p.texte = lisible(p.texte, fonds, 4.5); p.danger = lisible(p.danger, fonds, 5.5); p.succes = lisible(p.succes, fonds, 5.5);
  // carte principale : dégradé de « bien » vers un mélange bien / mal, resserré jusqu'à ce que le texte s'y lise partout
  const cl = "#ffffff", fo = "#16130a"; let fin = p.bien, claire = true;
  for (let k = 9; k >= 0; k--) {
    fin = melanger(p.bien, p.mal, k * 0.05); const rc = Math.min(rapport(p.bien, cl), rapport(fin, cl)), rf = Math.min(rapport(p.bien, fo), rapport(fin, fo));
    claire = rc >= rf; if (Math.max(rc, rf) >= 4.5) break;
  }
  p.hero_fin = fin; p.sur_hero = claire ? cl : fo;
  return p;
}
// 9.14 : couleur de la touche « Valider » du clavier, adaptée au thème : la teinte la plus éloignée de celles des lettres bien placées,
// mal placées et absentes, bien visible sur le fond (identique à couleur_valider de design.py)
function couleurValider(p) {
  const evitees = [];
  for (const k of ["bien", "mal", "absent"]) { const [h, l, s] = rgbToHls(...hexRgb(p[k]).map(v => v / 255)); if (s > 0.25 && l > 0.12 && l < 0.92) evitees.push(h * 360); }
  let meilleure = 0, ecart = -1;
  for (let t = 0; t < 360; t += 5) { const d = evitees.length ? Math.min(...evitees.map(e => Math.min(Math.abs(t - e), 360 - Math.abs(t - e)))) : 180; if (d > ecart) { meilleure = t; ecart = d; } }
  return rgbHex(hlsToRgb(meilleure / 360, p.sombre ? 0.6 : 0.42, 0.7).map(v => v * 255));
}
Socle.couleurs = { hexRgb, rgbHex, melanger, luminance, luminanceRel, rapport, contraste, lisible, eclaircir, rgbToHls, hlsToRgb, calculerPalette, couleurValider };
})();
if (typeof module !== "undefined") module.exports = Socle;
