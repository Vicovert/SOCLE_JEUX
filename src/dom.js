/* Socle — briques d'interface (reprises de web/smout.js de SMOUT : mêmes composants, sans rien du Motus). */
"use strict";
var Socle = globalThis.Socle = globalThis.Socle || {};
(function () {
function h(tag, attrs, ...enfants) {
  const [nom, ...classes] = tag.split(".");
  const e = document.createElement(nom || "div");
  if (classes.length) e.className = classes.join(" ");
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "style" && typeof v === "object") { for (const [sk, sv] of Object.entries(v)) { if (sv === null || sv === undefined) continue; if (sk.startsWith("--")) e.style.setProperty(sk, sv); else e.style[sk] = sv; } }
    else if (k === "class") e.className += " " + v;
    else if (k === "html") e.innerHTML = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of enfants.flat()) if (c !== null && c !== undefined && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}
const APP = () => document.getElementById("app");
let nettoyageEcran = [];
Socle.enAccueil = false; Socle.enJeu = false; Socle.quitterJeu = null;  // quitterJeu : fonction du jeu qui demande la confirmation elle-même (retour du téléphone) ; enAccueil : le retour du téléphone y quitte la page ; enJeu : partie en cours (le retour demande confirmation)
function ecran(...enfants) {
  Socle.enAccueil = false; Socle.enJeu = false; Socle.quitterJeu = null;
  nettoyageEcran.forEach(f => { try { f(); } catch (e) {} }); nettoyageEcran = [];
  document.querySelectorAll(".tiroir-inviter").forEach(e => e.remove());
  document.onkeydown = null;
  const a = APP(); a.innerHTML = ""; const p = h("div.page", {}, ...enfants); a.append(p); window.scrollTo(0, 0); return p;
}
const SVG = {
  check: '<path d="M5 12l5 5 9-10"/>', fermer: '<path d="M6 6l12 12M18 6L6 18"/>',
  deconnexion: '<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4"/><path d="M15 16l4-4-4-4"/><path d="M19 12H9"/>',
  retour: '<path d="M14 6l-6 6 6 6"/>',
  aide: '<circle cx="12" cy="12" r="10"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5v.7"/><circle cx="12" cy="17.2" r=".6" fill="currentColor"/>',
  palette: '<circle cx="12" cy="12" r="10"/><circle cx="7.5" cy="10.5" r="1.4" fill="currentColor"/><circle cx="12" cy="7" r="1.4" fill="currentColor"/><circle cx="16.5" cy="10.5" r="1.4" fill="currentColor"/><circle cx="15" cy="16" r="2.2"/>',
  reglages: '<circle cx="12" cy="12" r="3.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  copier: '<rect x="9" y="9" width="12" height="12" rx="3"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
  rafraichir: '<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', moins: '<path d="M5 12h14"/>',
  engrenage: '<circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>', jouer: '<path d="M8 5l11 7-11 7z"/>', infini: '<path d="M5 12c0-2.5 1.8-4 3.8-4 3.5 0 3.5 8 7.2 8 2 0 3-1.7 3-4s-1-4-3-4c-3.7 0-3.7 8-7.2 8-2 0-3.8-1.5-3.8-4z"/>',
  chevron: '<path d="M9 6l6 6-6 6"/>', check: '<path d="M5 12l5 5 9-10"/>', deconnexion: '<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4"/><path d="M15 16l4-4-4-4"/><path d="M19 12H9"/>',
  couronne: '<path d="M3 18h18l-2-10-5 5-2-7-2 7-5-5z"/>',
  cloche: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>', fermer: '<path d="M6 6l12 12M18 6L6 18"/>',
  amis: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2c2.8.3 5 2.7 5 5.8"/>',
  salon: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',  // flèche de retour (bouton « Lobby »)
  stats: '<path d="M6 20v-7M12 20V6M18 20v-10"/>',
  entrer: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M4 12h11M11 8l4 4-4 4"/>', oeil: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  // 10.0 : icônes des pages de réglages (mêmes dessins dans design.py, ICONES_REGLAGES)
  enveloppe: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M4 7l8 6 8-6"/>', horloge: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  ami_ok: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c.6-3.4 3-5.5 6-5.5 1.6 0 3 .5 4 1.3"/><path d="M15 18l2.2 2.2L22 15.5"/>',
  calendrier: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M9.5 15l2 2 3.5-3.5"/>',
  lignes: '<rect x="4" y="4" width="16" height="4" rx="1.2"/><rect x="4" y="10" width="16" height="4" rx="1.2"/><rect x="4" y="16" width="16" height="4" rx="1.2"/>',
  regle: '<path d="M3 16.5L16.5 3 21 7.5 7.5 21z"/><path d="M7 12.5l2 2M10 9.5l2 2M13 6.5l2 2"/>', eclair: '<path d="M13 2L4.5 13.5H11L10 22l8.5-11.5H12z"/>',
  crayon: '<path d="M4 20h4L19 9l-4-4L4 16z M14 6l4 4"/>',
  cadenas: '<rect x="5" y="11" width="14" height="10" rx="2.5" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
};
const svg = (nom, taille) => `<svg viewBox="0 0 24 24"${taille ? ` style="width:${taille}px;height:${taille}px"` : ""}>${SVG[nom]}</svg>`;
// remplace le contenu seulement si ce qui s'affiche a changé : un bouton redessiné pendant qu'on appuie dessus perd le clic
function remplacer(e, ...enfants) { const neuf = h("div", {}, ...enfants); if (neuf.innerHTML !== e.innerHTML) e.replaceChildren(...neuf.childNodes); }
const icone = (nom, onclick, cadre = false, titre = "") => h("button.icone" + (cadre ? ".cadre" : ""), { onclick, html: svg(nom), "aria-label": titre || nom, title: titre });
// bouton ; si onclick renvoie une promesse (création d'un salon, connexion…), les appuis suivants sont ignorés jusqu'à ce qu'elle soit finie
function bouton(texte, onclick, opts = {}) {
  let occupe = false;
  const appuyer = e => { if (b.disabled || occupe) return; const r = onclick(e); if (r && typeof r.then === "function") { occupe = true; r.then(() => { occupe = false; }, x => { occupe = false; throw x; }); } };
  const b = h("button.btn" + (opts.variante ? "." + opts.variante : "") + (opts.grand ? ".grand" : ""), { onclick: appuyer, style: { width: opts.largeur ? opts.largeur + "px" : null, height: opts.hauteur ? opts.hauteur + "px" : null, maxWidth: "100%" } }, texte);
  return b;
}
function chips(valeurs, valeur, onchange) {
  const e = h("div.chips"); e.valeur = valeur; e.actif = true;
  const bs = valeurs.map(v => h("button.chip", { onclick: () => { if (!e.actif || v === e.valeur) return; e.set(v); onchange && onchange(v); } }, String(v)));
  e.append(...bs);
  e.set = v => { e.valeur = v; bs.forEach((b, i) => b.classList.toggle("sel", valeurs[i] === v)); };
  e.activer = s => { e.actif = s; bs.forEach(b => b.disabled = !s); };
  e.set(valeur); return e;
}
function stepper(mini, maxi, valeur, pas, onchange, fmt = String) {
  const e = h("div.stepper"); e.valeur = valeur; e.actif = true;
  const v = h("span.v");
  const m = icone("moins", () => chg(-1), true), p = icone("plus", () => chg(1), true);
  function chg(s) { if (!e.actif) return; const n = Math.max(mini, Math.min(maxi, e.valeur + s * pas)); if (n !== e.valeur) { e.set(n); onchange && onchange(n); } }
  e.set = n => { e.valeur = n; v.textContent = fmt(n); };
  e.activer = s => { e.actif = s; m.disabled = !s; p.disabled = !s; v.style.color = s ? "" : "var(--texte2)"; };
  e.append(m, v, p); e.set(valeur); return e;
}
function curseur(mini, maxi, valeur, pas, onchange, fmt = String) {
  const inp = h("input", { type: "range", min: mini, max: maxi, step: pas, value: valeur }), v = h("span.val");
  const e = h("div.curseur", {}, inp, v); e.valeur = valeur; e.actif = true;
  const aff = () => { v.textContent = fmt(e.valeur); inp.style.setProperty("--p", `${(e.valeur - mini) / (maxi - mini) * 100}%`); };
  inp.addEventListener("input", () => { e.valeur = +inp.value; aff(); onchange && onchange(e.valeur); });
  e.set = n => { e.valeur = n; inp.value = n; aff(); };
  e.activer = s => { e.actif = s; inp.disabled = !s; };
  aff(); return e;
}
/* valeur suivante (s = +1) ou précédente (s = -1) : dans `valeurs` si donné (ex. temps), sinon de `pas` en `pas` */
function caseACocher(texte, valeur, onchange) {
  const e = h("div.case" + (valeur ? ".on" : ""), { onclick: () => { e.valeur = !e.valeur; e.classList.toggle("on", e.valeur); onchange && onchange(e.valeur); } }, h("div.b", { html: svg("check") }), texte);
  e.valeur = valeur; return e;
}
function superposition(contenu, largeur = 520) {
  const v = h("div.voile.cache", {}, h("div.panneau", { style: { width: largeur + "px" } }, contenu));
  v.montrer = () => v.classList.remove("cache"); v.cacher = () => v.classList.add("cache");
  document.body.append(v); nettoyageEcran.push(() => v.remove()); return v;
}
// 9.1 : fenêtres maison (plus de confirm / alert du navigateur). boutons : [[texte, valeur, variante]] ; renvoie la valeur du bouton choisi.
function dialogue(titre, texte, boutons, largeur = 480) {
  return new Promise(fin => {
    let fait = false; const choisir = v => { if (fait) return; fait = true; o.remove(); fin(v); };
    const o = superposition(h("div.col.dialogue", {}, h("div.titre", { style: { fontSize: "25px" } }, titre),
      texte ? h("div.t2", { style: { margin: "6px 0 18px", whiteSpace: "pre-line" } }, texte) : h("div", { style: { height: "14px" } }),
      h("div.ligne", { style: { gap: "10px", justifyContent: "flex-end", flexWrap: "wrap" } },
        boutons.map(([t, v, variante], i) => { const b = bouton(t, () => choisir(v), { variante, largeur: Math.max(120, 14 + t.length * 9) }); b.classList.add(i === boutons.length - 1 ? "dlg-oui" : "dlg-non"); return b; }))), largeur);
    nettoyageEcran.push(() => choisir(boutons[0][1]));  // écran changé : comme « Annuler »
    o.montrer();
  });
}
const confirmer = (titre, texte, oui = "Confirmer", non = "Annuler") => dialogue(titre, texte, [[non, false, "discret"], [oui, true]]);
const informer = (texte, titre = "Information") => dialogue(titre, texte, [["OK", true]]);
// 10.0 : bouton retour avec le nom de la page où l'on revient (« ‹ Accueil »), comme BoutonRetour du PC
function boutonRetour(onRetour, nom, aria = "Retour") {
  return h("button.icone.retour-pill" + (nom === "Quitter" ? ".quitter" : ""), { type: "button", "aria-label": aria, onclick: () => onRetour(), html: `${svg("retour")}<span>${nom}</span>` });
}
const nomsEcrans = new Map();  // nom du bouton retour d'un écran : Socle.nommerEcran(fonction, "Accueil")
Socle.nommerEcran = (f, nom) => nomsEcrans.set(f, nom);
Socle.nomRetour = f => nomsEcrans.get(f) || "Retour";
function entete(titre, onRetour, droite, nom) {
  return h("div.entete", {}, onRetour ? boutonRetour(onRetour, nom || Socle.nomRetour(onRetour)) : h("div", { style: { width: "40px" } }), h("div.milieu", {}, titre), droite || h("div", { style: { width: "40px" } }));
}
function interrupteur(valeur, onchange) {
  const e = h("button.rg-sw", { type: "button", role: "switch", onclick: () => { e.set(!e.valeur); onchange && onchange(e.valeur); } });
  e.set = v => { e.valeur = !!v; e.classList.toggle("on", e.valeur); e.setAttribute("aria-checked", String(e.valeur)); };
  e.set(valeur); return e;
}
function segments(valeurs, valeur, onchange) {
  const e = h("div.rg-seg");
  const bs = valeurs.map(v => h("button", { type: "button", onclick: () => { if (v === e.valeur) return; e.set(v); onchange && onchange(v); } }, String(v)));
  e.set = v => { e.valeur = v; bs.forEach((b, i) => b.classList.toggle("on", valeurs[i] === v)); };
  e.append(...bs); e.set(valeur); return e;
}
function ligneReglage(ic, nom, controle, o = {}) {  // o.desc : texte (ou élément) sous l'intitulé ; o.dessous : contrôle sous l'intitulé
  const d = o.desc == null ? null : typeof o.desc === "string" ? h("div.rg-d", {}, o.desc) : o.desc;
  const tete = [h("div.rg-ico", { html: svg(ic) }), h("div.rg-t", {}, h("div.rg-n", {}, nom), d)];
  return o.dessous ? h("div.rg-l.dessous", {}, h("div.rg-r", {}, ...tete), controle) : h("div.rg-l" + (o.large ? ".large" : ""), {}, ...tete, controle);  // large : contrôle passé dessous sur téléphone
}
const groupeReglages = (titre, ...lignes) => [h("div.rg-gt", {}, titre), h("div.rg-carte", {}, ...lignes.filter(Boolean))];

const mmss = v => `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(Math.floor(v % 60)).padStart(2, "0")}`;
Socle.dom = { h, APP, ecran, remplacer, SVG, svg, icone, bouton, chips, stepper, curseur, caseACocher, superposition, dialogue, confirmer, informer, boutonRetour, entete, interrupteur, segments, ligneReglage, groupeReglages, mmss, ajouterNettoyage: f => nettoyageEcran.push(f) };
})();
if (typeof module !== "undefined") module.exports = Socle;
