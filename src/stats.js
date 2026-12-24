/* Socle — statistiques : stockage des dernières parties d'un jeu (<cle> = { parties: [...] }, les plus récentes d'abord, 500 au plus ;
   la clé se synchronise avec le compte si le jeu la déclare dans demarrer({ synchro: [cle] })) et page « Statistiques » commune
   (liste de groupes, une ligne par statistique : icône, intitulé, valeur à droite ; dernières parties). Chaque jeu calcule ses chiffres.
   Socle.Stats.lire(cle) → { parties } · enregistrer(cle, partie, { max, id }) (id : une partie déjà vue, même id, n'est pas comptée deux fois)
   Deux appareils du même compte : leurs parties sont réunies (reunirParties), aucune n'est perdue.
   Socle.Stats.page({ titre?, retour?, nomRetour?, groupes: [{ titre, lignes: [{ icone?, nom, valeur, desc? }] }],
                      graphique?: { titre, points: [{ t: date en ms, v: valeur }], plage?: "30 j", unite?, format?, vide? }   (courbe sur toutes les parties, jours glissants 1 j / 7 j / 30 j / 90 j / 1 an / Tout),
                      historique?: { titre, lignes: [{ nom, desc?, valeur, onclick? }], vide? } }) */
"use strict";
var Socle = globalThis.Socle = globalThis.Socle || {};
(function () {
  const MAX = 500;
  function lire(cle) {
    try { const v = JSON.parse(localStorage.getItem(cle)); return v && Array.isArray(v.parties) ? { parties: v.parties.filter(p => p && typeof p === "object") } : { parties: [] }; }
    catch (e) { return { parties: [] }; }
  }
  function enregistrer(cle, partie, o = {}) {
    const s = lire(cle);
    if (o.id != null) { if (s.parties.slice(0, 50).some(p => p.id === o.id)) return false; partie = Object.assign({}, partie, { id: o.id }); }
    s.parties.unshift(partie); s.parties = s.parties.slice(0, o.max || MAX);
    try { localStorage.setItem(cle, JSON.stringify(s)); } catch (e) {}
    return true;
  }
  // parties de deux appareils du même compte : toutes gardées, une seule fois chacune (même id, ou même contenu), les plus récentes d'abord
  function reunirParties(a, b, max = MAX) {
    a = Array.isArray(a) ? a : []; b = Array.isArray(b) ? b : [];
    const vues = new Map(); for (const p of [...a, ...b]) { if (!p || typeof p !== "object") continue; const c = p.id != null ? "id:" + p.id : Socle.Synchro.empreinte(p); if (!vues.has(c)) vues.set(c, p); }
    const quand = p => new Date(p.date).getTime() || 0;
    return [...vues.values()].sort((x, y) => quand(y) - quand(x)).slice(0, Math.max(max, a.length, b.length));
  }
  /* courbe d'évolution « boursière » : toutes les parties (points { t: date en ms, v: valeur }), plage affichée au choix.
     regrouper(points, plage, maintenant = Date.now()) → les points de la plage, une partie = un point (jamais de moyenne par jour ni par semaine). */
  const JOUR = 864e5, PLAGES = { "1 j": JOUR, "7 j": 7 * JOUR, "30 j": 30 * JOUR, "90 j": 90 * JOUR, "1 an": 365 * JOUR, Tout: Infinity };
  function regrouper(points, plage, maintenant = Date.now()) {
    const debut = maintenant - (PLAGES[plage] || Infinity);   // jours glissants : les N derniers jours jusqu'à maintenant
    const l = points.filter(p => Number.isFinite(p.t) && Number.isFinite(p.v) && p.t >= debut).sort((a, b) => a.t - b.t);
    return l.map(p => ({ t: p.t, v: p.v, n: 1 }));
  }
  const dateCourte = (t, plage) => new Date(t).toLocaleString("fr-FR", plage === "1 j" ? { hour: "2-digit", minute: "2-digit" } : plage === "Tout" || plage === "1 an" ? { day: "numeric", month: "short", year: "2-digit" } : { day: "numeric", month: "short" });
  function graphique(g) {
    const { h, segments } = Socle.dom, W = 320, H = 170, m = { g: 36, d: 12, h: 14, b: 22 }, NS = "http://www.w3.org/2000/svg";
    const el = (t, a, tx) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (tx != null) e.textContent = tx; return e; };
    const fmt = g.format || (v => String(Math.round(v * 10) / 10)), tous = (g.points || []).filter(p => Number.isFinite(p.t) && Number.isFinite(p.v));
    const zone = h("div"), info = h("div.rg-d.gr-info", {}, " "), carte = h("div.rg-carte.gr-carte", {});
    let plage = g.plage || "30 j";
    const dessiner = () => {
      const pts = regrouper(tous, plage); zone.replaceChildren();
      if (pts.length < 2) { zone.append(h("div.rg-d", { style: { padding: "26px 8px", textAlign: "center" } }, tous.length < 2 ? (g.vide || "Pas assez de parties pour tracer une courbe.") : "Pas assez de parties sur cette période.")); info.textContent = " "; return; }
      const vs = pts.map(p => p.v), mn = Math.min(...vs), mx = Math.max(...vs), marge = (mx - mn) || 1, bas = Math.max(0, mn - marge * .15), haut = mx + marge * .15;
      const t0 = pts[0].t, t1 = pts[pts.length - 1].t, x = t => m.g + (W - m.g - m.d) * (t1 === t0 ? .5 : (t - t0) / (t1 - t0)), y = v => m.h + (H - m.h - m.b) * (1 - (v - bas) / (haut - bas));
      const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "graphique-stats", role: "img" });
      for (let i = 0; i <= 3; i++) { const v = bas + (haut - bas) * i / 3; svg.append(el("line", { x1: m.g, x2: W - m.d, y1: y(v), y2: y(v), class: "gr-grille" }), el("text", { x: m.g - 6, y: y(v) + 3.5, class: "gr-axe", style: "font-family:var(--f-texte);font-weight:600;letter-spacing:0", "text-anchor": "end" }, fmt(v))); }
      svg.append(el("text", { x: m.g, y: H - 5, class: "gr-axe", style: "font-family:var(--f-texte);font-weight:600;letter-spacing:0" }, dateCourte(t0, plage)), el("text", { x: W - m.d, y: H - 5, class: "gr-axe", style: "font-family:var(--f-texte);font-weight:600;letter-spacing:0", "text-anchor": "end" }, dateCourte(t1, plage)));
      const ligne = pts.map(p => `${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`);
      svg.append(el("polygon", { points: `${m.g},${H - m.b} ${ligne.join(" ")} ${x(t1).toFixed(1)},${H - m.b}`, class: "gr-aire" }), el("polyline", { points: ligne.join(" "), class: "gr-ligne" }));
      if (pts.length <= 40) pts.forEach(p => svg.append(el("circle", { cx: x(p.t), cy: y(p.v), r: 2.8, class: "gr-point" })));
      const repere = el("circle", { r: 5, class: "gr-repere", cx: -10, cy: -10 }); svg.append(repere);
      const montrer = ev => { const r = svg.getBoundingClientRect(), px = (ev.clientX - r.left) / r.width * W; let b = pts[0];
        for (const p of pts) if (Math.abs(x(p.t) - px) < Math.abs(x(b.t) - px)) b = p;
        repere.setAttribute("cx", x(b.t)); repere.setAttribute("cy", y(b.v)); info.textContent = `${dateCourte(b.t, plage)} · ${fmt(b.v)}${b.n > 1 ? ` (moyenne de ${b.n} parties)` : ""}`; };
      svg.addEventListener("pointerdown", montrer); svg.addEventListener("pointermove", montrer);
      zone.append(svg); info.textContent = " ";
    };
    carte.append(segments(Object.keys(PLAGES), plage, v => { plage = v; dessiner(); }), zone, info); dessiner();
    return carte;
  }
  const nombre = n => Number(n).toLocaleString("fr-FR");
  function page(o = {}) {
    const { h, ecran, entete, ligneReglage, groupeReglages } = Socle.dom;
    const val = v => h("div.valeur-stat", {}, String(v));
    const ligne = l => ligneReglage(l.icone || "stats", l.nom, val(l.valeur), l.desc ? { desc: l.desc } : {});
    const blocs = (o.groupes || []).filter(g => g && g.lignes && g.lignes.length).map(g => groupeReglages(g.titre, ...g.lignes.map(ligne))).flat();
    let hist = [];
    if (o.historique) {
      const lignes = o.historique.lignes || [];
      hist = lignes.length ? groupeReglages(o.historique.titre, ...lignes.map(l => {
        const e = h("div.rg-l" + (l.onclick ? ".hist-l" : ""), {}, h("div.rg-t", {}, h("div.rg-n", {}, l.nom), l.desc ? h("div.rg-d", {}, l.desc) : null), val(l.valeur), l.onclick ? h("span.hist-ch", { html: Socle.dom.svg("chevron", 16) }) : null);
        if (l.onclick) e.onclick = l.onclick; return e; }))
        : [h("div.rg-gt", {}, o.historique.titre), h("div.rg-carte", {}, h("div.rg-l", {}, h("div.rg-d", {}, o.historique.vide || "Aucune partie pour le moment.")))];
    }
    ecran(entete("", o.retour || Socle.accueil, null, o.nomRetour || "Accueil"), h("div.rg.page-stats", {}, h("div.rg-titre", {}, o.titre || "Statistiques"), ...blocs,
      ...(o.graphique ? [h("div.rg-gt", {}, o.graphique.titre), graphique(o.graphique)] : []), ...hist));
  }
  Socle.Stats = { lire, enregistrer, page, nombre, regrouper, reunirParties };
})();
if (typeof module !== "undefined") module.exports = Socle.Stats;
