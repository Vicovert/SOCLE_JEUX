/* Socle — réunion de l'avancement de deux appareils du même compte (règles pures, utilisées par Socle.Compte dans compte.js).
   À chaque synchronisation, on garde l'empreinte de chaque champ envoyé ou reçu. Ensuite, un champ dont l'empreinte n'est plus la même a
   changé : ici si c'est celui de l'appareil, ailleurs si c'est celui du compte. Avancement = { cle: { champ: valeur } }, un champ vide (null)
   vaut un champ absent. */
"use strict";
var Socle = globalThis.Socle = globalThis.Socle || {};
(function () {
  const estObjet = v => !!v && typeof v === "object" && !Array.isArray(v);
  // texte d'une valeur qui ne dépend pas de l'ordre des clés, puis empreinte courte (FNV-1a et longueur)
  const texte = v => Array.isArray(v) ? `[${v.map(texte).join(",")}]` : estObjet(v) ? `{${Object.keys(v).sort().map(k => JSON.stringify(k) + ":" + texte(v[k])).join(",")}}` : JSON.stringify(v === undefined ? null : v);
  function empreinte(v) {
    const s = texte(v); let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36) + "." + s.length.toString(36);
  }
  const VIDE = empreinte(null);
  // empreintes d'un avancement entier : { cle: { champ: empreinte } }, sans les champs vides
  function empreintes(avancement) {
    const o = {};
    for (const [cle, v] of Object.entries(avancement || {})) {
      const e = {}; for (const [c, x] of Object.entries(estObjet(v) ? v : { "": v })) if (x !== null && x !== undefined) e[c] = empreinte(x);
      if (Object.keys(e).length) o[cle] = e;
    }
    return o;
  }
  const identique = (avancement, connues) => texte(empreintes(avancement)) === texte(connues || {});
  const change = (connues, champ, v) => !!connues && (connues[champ] || VIDE) !== empreinte(v);
  // un objet de l'appareil et le même du compte → { champ: valeur (null : à supprimer) }. Changé d'un seul côté : ce côté ; des deux : le compte ;
  // connues absentes (jamais synchronisé) : le compte. Liste « parties » (Socle.Stats) : les parties des deux côtés sont gardées.
  function reunir(local, compte, connues, champs) {
    local = estObjet(local) ? local : {}; compte = estObjet(compte) ? compte : {};
    const o = {}, lire = (x, c) => x[c] === undefined ? null : x[c];
    for (const c of champs || new Set([...Object.keys(local), ...Object.keys(compte)])) {
      const l = lire(local, c), d = lire(compte, c);
      if (c === "parties" && (Array.isArray(l) || Array.isArray(d))) o[c] = Socle.Stats.reunirParties(l, d);
      else o[c] = change(connues, c, l) && !change(connues, c, d) ? l : d;
    }
    return o;
  }
  Socle.Synchro = { empreinte, empreintes, identique, change, reunir, estObjet };
})();
if (typeof module !== "undefined") module.exports = Socle.Synchro;
