/* Socle — jeux « du jour » (même défi pour tous, une fois par jour) : date locale, temps avant demain, graine commune,
   semaine du lundi au dimanche, série de jours de suite. Même convention que SMOUT (date de l'appareil).
   Socle.Jour.aujourdhui() → "AAAA-MM-JJ" · avantDemain() → "7 h 12" ou "20 min" · graine(texte) → entier (pour un tirage commun)
   semaine(date) → 7 dates (lundi → dimanche) · serie(datesJouees, aujourdhui) → jours de suite (hier compte si on n'a pas encore joué aujourd'hui) */
"use strict";
var Socle = globalThis.Socle = globalThis.Socle || {};
(function () {
  const p2 = n => String(n).padStart(2, "0");
  const texte = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const date = t => { const [a, m, j] = t.split("-").map(Number); return new Date(a, m - 1, j, 12); };   // midi : à l'abri des changements d'heure
  const decaler = (t, n) => { const d = date(t); d.setDate(d.getDate() + n); return texte(d); };
  const aujourdhui = (d = new Date()) => texte(d);
  function avantDemain(d = new Date()) {
    const m = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) - d, hh = Math.floor(m / 3600000), mn = Math.floor(m % 3600000 / 60000);
    return hh ? `${hh} h ${p2(mn)}` : `${Math.max(1, mn)} min`;
  }
  function graine(s) {   // FNV-1a
    let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function semaine(t) { const jour = (date(t).getDay() + 6) % 7; return Array.from({ length: 7 }, (_, i) => decaler(t, i - jour)); }
  function serie(jouees, auj) {
    const s = new Set(jouees); let d = s.has(auj) ? auj : decaler(auj, -1), n = 0;
    while (s.has(d)) { n++; d = decaler(d, -1); }
    return n;
  }
  const Jour = Socle.Jour = { aujourdhui, avantDemain, graine, semaine, serie, decaler };
  if (typeof module !== "undefined") module.exports = Jour;
})();
