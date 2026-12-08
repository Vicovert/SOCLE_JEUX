/* Fausse base Firebase (Realtime Database) qui applique de VRAIES règles, quelles qu'elles soient :
   les expressions .read / .write / .validate sont évaluées telles qu'écrites (auth, root, data, newData, now, $variables).
   Sémantique reprise de Firebase :
   - lecture permise si un .read vaut vrai sur le chemin, de la racine jusqu'au nœud lu (les droits descendent, jamais ne remontent) ;
   - écriture permise si un .write vaut vrai de la racine jusqu'au nœud écrit ;
   - .validate (ne descend pas) évalué sur chaque nœud non nul touché : les parents du nœud écrit et tout ce qu'il contient ;
   - une expression en erreur (auth nul, valeur absente…) vaut faux ;
   - PATCH (mise à jour multiple) : tout ou rien. { ".sv": "timestamp" } devient l'heure du serveur. */
"use strict";
const vm = require("vm");

const ctx = vm.createContext({});
vm.runInContext(`
  String.prototype.matches = function (re) { return re.test(String(this)); };
  String.prototype.beginsWith = function (s) { return String(this).startsWith(s); };
  String.prototype.contains = function (s) { return String(this).includes(s); };
  function Snap(racine, chemin) { this.r = racine; this.c = chemin; }
  Snap.prototype.brut = function () { let n = this.r; for (const k of this.c) { if (n === null || typeof n !== "object" || !(k in n)) return null; n = n[k]; } return n; };
  Snap.prototype.val = function () { const v = this.brut(); return v === undefined ? null : v; };
  Snap.prototype.exists = function () { return this.brut() !== null; };
  Snap.prototype.child = function (p) { return new Snap(this.r, this.c.concat(String(p).split("/").filter(Boolean))); };
  Snap.prototype.parent = function () { return new Snap(this.r, this.c.slice(0, -1)); };
  Snap.prototype.hasChild = function (p) { return this.child(p).exists(); };
  Snap.prototype.hasChildren = function (l) { const v = this.brut(); if (v === null || typeof v !== "object") return false; return l === undefined ? Object.keys(v).length > 0 : l.every(k => this.child(k).exists()); };
  Snap.prototype.numChildren = function () { const v = this.brut(); return v && typeof v === "object" ? Object.keys(v).length : 0; };
  Snap.prototype.isString = function () { return typeof this.brut() === "string"; };
  Snap.prototype.isNumber = function () { return typeof this.brut() === "number"; };
  Snap.prototype.isBoolean = function () { return typeof this.brut() === "boolean"; };
  Snap.prototype.getPriority = function () { return null; };
  globalThis.Snap = Snap;
`, ctx);
const compilees = new Map();
function evaluer(expr, env) {
  if (typeof expr === "boolean") return expr;
  const vars = Object.keys(env).sort();
  const cle = vars.join(",") + "\u0000" + expr;
  let f = compilees.get(cle);
  if (!f) { f = vm.runInContext(`(function (${vars.join(",")}) { return (${expr}); })`, ctx); compilees.set(cle, f); }
  try { return f(...vars.map(v => env[v])) === true; } catch (e) { return false; }
}

const copie = v => v === undefined ? null : JSON.parse(JSON.stringify(v));
function lireNoeud(racine, ch) { let n = racine; for (const k of ch) { if (n === null || typeof n !== "object" || !(k in n)) return null; n = n[k]; } return n === undefined ? null : n; }
// enlève les nœuds vides (Firebase ne garde ni objet vide ni null)
function nettoyer(n) {
  if (n === null || typeof n !== "object") return n;
  for (const k of Object.keys(n)) { n[k] = nettoyer(n[k]); if (n[k] === null || (typeof n[k] === "object" && !Object.keys(n[k]).length)) delete n[k]; }
  return Object.keys(n).length ? n : null;
}
function ecrireNoeud(racine, ch, val) {
  if (!ch.length) return nettoyer(copie(val));
  const r = racine && typeof racine === "object" ? racine : {};
  let n = r;
  for (const k of ch.slice(0, -1)) { if (!n[k] || typeof n[k] !== "object") n[k] = {}; n = n[k]; }
  n[ch[ch.length - 1]] = copie(val);
  return nettoyer(r) || {};
}
function resoudre(v, now) {
  if (v && typeof v === "object") { if (v[".sv"] === "timestamp") return now; for (const k of Object.keys(v)) v[k] = resoudre(v[k], now); }
  return v;
}

/* règles du nœud suivant : clé exacte, sinon la variable $… du niveau */
function descendre(regles, k) {
  if (!regles || typeof regles !== "object") return [null, null];
  if (k in regles && !k.startsWith(".")) return [regles[k], null];
  const v = Object.keys(regles).find(x => x.startsWith("$"));
  return v ? [regles[v], v] : [null, null];
}

function creer({ regles, donnees = {} }) {
  const R = regles.rules || regles;
  let D = nettoyer(copie(donnees)) || {};
  const snap = (racine, ch) => new ctx.Snap(racine, ch);
  const auth = uid => uid ? { uid, token: {}, provider: "password" } : null;

  function peutLire(uid, ch, now = Date.now()) {
    let r = R; const vars = {};
    for (let i = 0; i <= ch.length; i++) {
      if (r && ".read" in r && evaluer(r[".read"], Object.assign({ auth: auth(uid), root: snap(D, []), data: snap(D, ch.slice(0, i)), now }, vars))) return true;
      if (i === ch.length) break;
      const [s, v] = descendre(r, ch[i]); if (v) vars[v] = ch[i]; r = s; if (!r) break;
    }
    return false;
  }

  /* écritures : liste de [chemin, valeur] appliquées ensemble ; renvoie { ok, raison } */
  function ecrire(uid, ecritures, now = Date.now()) {
    let N = copie(D);
    for (const [ch, val] of ecritures) N = ecrireNoeud(N, ch, resoudre(copie(val), now));
    const env = (ch, vars) => Object.assign({ auth: auth(uid), root: snap(D, []), newData: snap(N, ch), data: snap(D, ch), now }, vars);
    for (const [ch] of ecritures) {
      // .write : un vrai sur le chemin suffit
      let r = R, ok = false; const vars = {};
      for (let i = 0; i <= ch.length && !ok; i++) {
        if (r && ".write" in r && evaluer(r[".write"], env(ch.slice(0, i), vars))) ok = true;
        if (i === ch.length || ok) break;
        const [s, v] = descendre(r, ch[i]); if (v) vars[v] = ch[i]; r = s; if (!r) break;
      }
      if (!ok) return { ok: false, raison: "écriture refusée : /" + ch.join("/") };
      // .validate : parents (avec leurs valeurs finales), puis le nœud écrit et tout son contenu
      r = R; const v2 = {};
      for (let i = 0; i < ch.length; i++) {
        if (r && ".validate" in r && lireNoeud(N, ch.slice(0, i)) !== null && !evaluer(r[".validate"], env(ch.slice(0, i), v2))) return { ok: false, raison: "validation refusée : /" + ch.slice(0, i).join("/") };
        const [s, v] = descendre(r, ch[i]); if (v) v2[v] = ch[i]; r = s; if (!r) break;
      }
      if (r || ch.length === 0) {
        const pb = valider(r || R, ch, Object.assign({}, v2));
        if (pb) return { ok: false, raison: "validation refusée : /" + pb.join("/") };
      }
    }
    D = N || {};
    return { ok: true };
    function valider(r, ch, vars) {
      const val = lireNoeud(N, ch);
      if (val === null || !r) return null;
      if (".validate" in r && !evaluer(r[".validate"], env(ch, vars))) return ch;
      if (typeof val === "object") for (const k of Object.keys(val)) {
        const [s, v] = descendre(r, k); if (!s) continue;
        const pb = valider(s, ch.concat(k), v ? Object.assign({}, vars, { [v]: k }) : vars); if (pb) return pb;
      }
      return null;
    }
  }

  return {
    lire: ch => copie(lireNoeud(D, ch)), peutLire, ecrire,
    tout: () => copie(D), remplacer: d => { D = nettoyer(copie(d)) || {}; },
    admin: (ch, val) => { D = ecrireNoeud(D, ch, val); },
  };
}

module.exports = { creer, evaluer };
