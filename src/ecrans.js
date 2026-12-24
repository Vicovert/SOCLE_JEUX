/* Socle — écrans communs : accueil (gabarit), Réglages, Thèmes, créateur de thème (repris de SMOUT, sans rien du Motus ni du compte).
   Un jeu s'enregistre avec Socle.demarrer({ id, nom, version, slogan, logo, entrees, reglagesJeu?, statistiques?, notifications?, retour?, accueilBas?() }),
   accueilBas : élément (ou promesse d'élément) affiché sous les cartes de l'accueil, par exemple un classement,
   ou seulement Socle.brancher(jeu) pour garder ses propres écrans (thème, compte, amis, synchro, sans accueil ni écouteur du retour). */
"use strict";
var Socle = globalThis.Socle = globalThis.Socle || {};
(function () {
const { h, ecran, bouton, icone, svg, SVG, entete, informer, confirmer, interrupteur, ligneReglage, groupeReglages } = Socle.dom;
const nomTheme = n => Socle.NOMS_THEMES[n] || (n === n.toUpperCase() ? n.charAt(0) + n.slice(1).toLowerCase() : n);
const roundRect = (ctx, x, y, w, h_, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h_, r); };

/* ---- démarrage et accueil */
// Socle.brancher(jeu) : le socle sans ses écrans (le jeu garde les siens) : thème, compte, amis, synchronisation.
// Aucun écouteur de retour du téléphone, aucun écran dessiné. Socle.demarrer = brancher + retour du téléphone + accueil.
Socle.brancher = jeu => {
  Socle.jeu = jeu; Socle.choisirJeu(jeu.id); Socle.chargerTheme();
  if (Socle.Compte) { Socle.Compte.demarrer(); Socle.Amis.demarrer(); if (Socle.Compte.email()) Socle.FB.jeton().then(t => t && Socle.FB.synchro()); }
  if (Socle.Notifs) Socle.Notifs.demarrer();
};
Socle.demarrer = jeu => {
  Socle.ecransDuSocle = true;
  if (jeu.retour !== false) installerRetour();   // demarrer({ retour: false }) : le jeu gère lui-même le bouton retour
  Socle.jeu = jeu; Socle.choisirJeu(jeu.id); Socle.chargerTheme(); Socle.accueil();
  if (Socle.Compte) { Socle.Compte.demarrer(); Socle.Amis.demarrer(); if (Socle.Compte.email()) Socle.FB.jeton().then(t => t && Socle.FB.synchro()); }
  if (Socle.Notifs) Socle.Notifs.demarrer();
};
/* accueil redessiné sans action du joueur (avancement reçu d'un autre appareil, minuit…) : jamais sous une fenêtre ouverte, elle serait fermée :
   on attend qu'elle se ferme. On reste à la même hauteur de page. */
let attenteAccueil = 0;
Socle.rafraichirAccueil = () => {
  clearTimeout(attenteAccueil); if (!Socle.enAccueil) return;
  if (document.querySelector(".voile:not(.cache)")) { attenteAccueil = setTimeout(Socle.rafraichirAccueil, 400); return; }
  const y = window.scrollY; Socle.accueil(); if (y) requestAnimationFrame(() => window.scrollTo(0, y));
};
Socle.accueil = function accueil() {
  clearTimeout(attenteAccueil);
  const j = Socle.jeu;
  const carte = e => { const sous = typeof e.sousTitre === "function" ? e.sousTitre() : e.sousTitre;   // sousTitre : texte, ou fonction recalculée à chaque affichage
    return h("button.carte-menu" + (e.classe || ""), { onclick: e.action }, h("div", {}, h("div.t", {}, e.titre), sous ? h("div.s", {}, sous) : null), h("span.chevron", { html: svg("chevron", 22) })); };
  const bas = h("div.accueil-bas", { style: { width: "100%", display: "flex", justifyContent: "center", marginTop: "14px" } });
  if (j.accueilBas) Promise.resolve().then(() => j.accueilBas()).then(e => { if (e && bas.isConnected) bas.append(e); }).catch(() => {});
  const lignes = []; for (let i = 0; i < j.entrees.length; i += 2) lignes.push(h("div.menu-ligne", {}, ...j.entrees.slice(i, i + 2).map(carte)));
  ecran(
    h("div.ligne", { style: { justifyContent: "flex-end", gap: "16px", padding: "22px 28px 0" } },
      h("div.t2.version", { style: { marginRight: "auto", fontSize: "14px" } }, `v${j.version}`),
      icone("palette", () => Socle.themes(), true, "Thèmes"),
      j.statistiques ? icone("stats", () => j.statistiques(), true, "Statistiques") : null,
      j.reglagesJeu || j.notifications ? icone("engrenage", () => Socle.reglages(), true, "Réglages") : null, Socle.boutonProfil ? Socle.boutonProfil() : null),
    h("div.centre", { style: { flex: 1, justifyContent: "safe center", gap: "12px", padding: "16px 0 28px" } },
      j.logo(), ...(j.slogan ? [h("div.t2", { style: { fontSize: "19px", margin: "0 0 22px" } }, j.slogan)] : []), ...lignes, ...(j.accueilBas ? [bas] : [])));
  Socle.enAccueil = true;
  if (Socle.exigerPseudo) setTimeout(Socle.exigerPseudo, 400);
};
Socle.nommerEcran(Socle.accueil, "Accueil");

/* ---- Réglages : notifications (si le jeu les active), puis ceux du jeu (le thème se choisit avec la palette de l'accueil) */
Socle.reglages = function reglages() {
  const page = h("div.rg.page-reglages", {}, h("div.rg-titre", {}, "Réglages"));
  ecran(entete("", Socle.accueil), page).dataset.ecran = "reglages";   // data-ecran : page à retrouver après un rechargement (au jeu de le faire)
  if (Socle.Notifs && Socle.Notifs.actif()) page.append(...[].concat(Socle.Notifs.section()));
  const extra = Socle.jeu.reglagesJeu && Socle.jeu.reglagesJeu();
  if (extra) page.append(...[].concat(extra));
};
Socle.nommerEcran(Socle.reglages, "Réglages");

/* ---- quitter une partie : confirmation (bouton de l'écran ou retour du téléphone) */
Socle.quitterAvecConfirmation = async (message, onOui) => { if (await confirmer("Quitter la partie ?", message, "Quitter")) onOui(); };

/* ---- aperçu d'un thème (même dessin pour tous les jeux : couleurs, tuiles, panneau, bouton) */
function dessinerApercu(cv, p, x0, y0, taille, ecart) {
  const ctx = cv.getContext("2d");
  [p.tuile, p.bien, p.mal, p.absent, p.vide].forEach((c, i) => { ctx.fillStyle = c; roundRect(ctx, x0 + i * (taille + ecart), y0, taille, taille, 8); ctx.fill(); });
  const y1 = y0 + taille + ecart + 6, f = getComputedStyle(document.body).getPropertyValue("--f-texte");
  ctx.fillStyle = p.panneau; roundRect(ctx, x0, y1, 5 * taille + 4 * ecart, taille * 1.7, 10); ctx.fill();
  ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillStyle = p.texte; ctx.font = `700 15px ${f}`; ctx.fillText("Texte du jeu", x0 + 14, y1 + taille * 0.55);
  ctx.fillStyle = p.texte2; ctx.font = `400 13px ${f}`; ctx.fillText("Texte secondaire", x0 + 14, y1 + taille * 1.15);
}
function apercuTheme(cv, p) {
  const ctx = cv.getContext("2d"), f = getComputedStyle(document.body);
  // aperçu propre au jeu (jeu.apercuTheme(ctx, palette, largeur, hauteur) dessine tout, fond compris) ; sinon l'aperçu commun
  if (Socle.jeu && Socle.jeu.apercuTheme) { try { ctx.fillStyle = p.fond; roundRect(ctx, 0, 0, 294, 330, 14); ctx.fill(); Socle.jeu.apercuTheme(ctx, p, 294, 330); return; } catch (e) {} }
  ctx.fillStyle = p.fond; roundRect(ctx, 0, 0, 294, 330, 14); ctx.fill();
  ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.fillStyle = p.texte2; ctx.font = `600 11px ${f.getPropertyValue("--f-texte")}`; ctx.fillText("TITRE", 147, 32);
  ctx.font = `700 28px ${f.getPropertyValue("--f-chiffres")}`; ctx.fillStyle = p.texte; ctx.fillText("01:42", 147, 66);
  dessinerApercu(cv, p, 22, 96, 46, 7);
  ctx.fillStyle = p.accent; roundRect(ctx, 22, 262, 250, 42, 10); ctx.fill();
  ctx.fillStyle = p.sur_accent; ctx.font = `600 14px ${f.getPropertyValue("--f-texte")}`; ctx.textBaseline = "middle"; ctx.fillText("Bouton principal", 147, 284);
}

/* ---- thèmes */
function miniTheme(nom, t, choisi, actuel, onclick, onSuppr) {
  const p = Socle.couleurs.calculerPalette(t);
  const L = (Socle.jeu && Socle.jeu.lettresTheme) || [];  // jeu.lettresTheme : 5 lettres sur les pastilles (ex. celles du titre du jeu)
  const etats = [[L[0] || "", "bien"], [L[1] || "", "tuile"], [L[2] || "", "mal"], [L[3] || "", "vide"], [L[4] || "", "accent"]];
  const fg = e => e === "bien" ? p.sur_bien : e === "mal" ? p.sur_mal : e === "accent" ? p.sur_accent : p.texte;
  const c = h("div.carte-theme" + (choisi ? ".choisi" : ""), { onclick, style: { background: p.fond, boxShadow: p.fond === Socle.P.fond ? `inset 0 0 0 1px ${p.bordure}` : null } },
    h("div.mt", {}, etats.map(([ch, e]) => h("span", { style: { background: p[e], color: fg(e) } }, ch))),
    h("div.nm", { style: { color: p.texte } }, nomTheme(nom)),
    actuel ? h("span.ok", { html: `<svg viewBox="0 0 24 24" style="width:20px;height:20px;stroke:${p.texte};stroke-width:2.5;fill:none;stroke-linecap:round;stroke-linejoin:round">${SVG.check}</svg>` }) : null);
  if (onSuppr) c.append(h("button.x", { style: { background: p.panneau, color: p.texte }, onclick: e => { e.stopPropagation(); onSuppr(); } }, "×"));
  return c;
}
Socle.themes = function themes(choix) {
  const yAvant = document.querySelector(".carte-theme") ? window.scrollY : 0;  // choisir un thème ne ramène pas en haut de page
  if (typeof choix !== "string" || !Socle.THEMES[choix]) choix = Socle.themeActuel;  // appelée aussi comme gestionnaire de clic
  const t = Socle.THEMES[choix], p = Socle.couleurs.calculerPalette(t);
  const cv = h("canvas", { width: 294, height: 330, style: { borderRadius: "14px", margin: "14px 0 18px" } });
  apercuTheme(cv, p);
  const actuel = choix === Socle.themeActuel;
  const btn = bouton(actuel ? "Thème actuel ✓" : "Appliquer ce thème", () => { Socle.changerTheme(choix); Socle.themes(choix); }, { largeur: 294, hauteur: 50, variante: actuel ? "discret" : null });
  btn.disabled = actuel;
  const liste = h("div", { style: { flex: 1, minWidth: "240px" } });
  const cats = {}; for (const [n, th] of Object.entries(Socle.THEMES)) (cats[th.type || "CLASSIQUE"] ||= []).push(n);
  const nbPerso = (cats.PERSO || []).length;
  for (const cat of Socle.ORDRE_CATEGORIES) {
    const noms = cats[cat] || []; if (!noms.length && cat !== "PERSO") continue;
    liste.append(h("div.caps", { style: { margin: "10px 0 8px" } }, Socle.CATEGORIES[cat] || cat));
    const g = h("div.cartes-themes");
    noms.forEach(n => g.append(miniTheme(n, Socle.THEMES[n], n === choix, n === Socle.themeActuel, () => Socle.themes(n), cat === "PERSO" ? () => supprimerTheme(n) : null)));
    if (cat === "PERSO") g.append(h("button.carte-ajout", { onclick: () => nbPerso < 4 && Socle.createurTheme(), style: { cursor: nbPerso < 4 ? "pointer" : "default" } }, nbPerso < 4 ? "+ Créer mon thème" : "Limite de 4 thèmes perso"));
    liste.append(g);
  }
  btn.style.width = "100%";
  ecran(entete("", Socle.accueil), h("div", { style: { padding: "0 4vw 30px" } },
    h("div.titre", { style: { fontSize: "46px", margin: "0 0 22px" } }, "Thèmes"),
    h("div.ligne.themes-corps", {},
      h("div.panneau.centre.theme-apercu", {}, h("div.caps", {}, `Aperçu · ${nomTheme(choix)}`), cv, btn), liste))).dataset.ecran = "themes";
  if (yAvant) window.scrollTo(0, yAvant);
}
function supprimerTheme(n) {
  delete Socle.THEMES[n]; if (Socle.themeActuel === n) Socle.changerTheme(Socle.THEME_DEFAUT);
  Socle.config.maj({ custom_themes: Object.fromEntries(Object.entries(Socle.THEMES).filter(([, t]) => t.type === "PERSO")) }); Socle.themes();
}
Socle.createurTheme = function createurTheme() {
  const PROPS = [["bg", "Fond"], ["tuile", "Tuile"], ["accent1", "Couleur 1"], ["accent2", "Couleur 2"], ["muted", "Couleur discrète"], ["btn1", "Bouton principal"], ["txt1", "Texte"], ["txt3", "Texte secondaire"]];
  const cur = Object.assign({}, Socle.THEMES[Socle.themeActuel]); cur.tuile = cur.tuile || Socle.P.tuile; ["panel", "vide", "bordure"].forEach(k => delete cur[k]); cur.type = "PERSO";
  let sel = "bg";
  const cv = h("canvas", { width: 286, height: 300, style: { borderRadius: "14px", marginTop: "12px" } });
  const lignes = PROPS.map(([k, l]) => { const sw = h("div", { style: { width: "30px", height: "30px", borderRadius: "8px" } }); const lb = h("span", {}, l);
    const r = h("div.ligne", { style: { gap: "10px", padding: "4px 0", cursor: "pointer", fontSize: "15px" }, onclick: () => { sel = k; hex.value = cur[k]; picker.set(cur[k]); rafraichir(); } }, sw, lb); r.sw = sw; r.lb = lb; r.k = k; return r; });
  const hex = h("input.champ.mono", { style: { width: "240px", height: "44px", fontSize: "15px" }, maxlength: 7 });
  hex.addEventListener("input", () => { if (/^#[0-9a-fA-F]{6}$/.test(hex.value)) { cur[sel] = hex.value.toLowerCase(); picker.set(cur[sel]); rafraichir(); } });
  const nom = h("input.champ", { style: { width: "240px", height: "44px", fontSize: "15px" }, value: "MON THÈME" });
  const picker = nuancier(c => { cur[sel] = c; hex.value = c; rafraichir(); });
  function rafraichir() {
    lignes.forEach(r => { r.sw.style.background = cur[r.k] || "#000"; r.sw.style.boxShadow = `inset 0 0 0 ${r.k === sel ? 2.5 : 1}px ${r.k === sel ? Socle.P.mal : Socle.P.bordure}`; r.lb.style.color = r.k === sel ? Socle.P.texte : Socle.P.texte2; });
    const p = Socle.couleurs.calculerPalette(cur), ctx = cv.getContext("2d"); ctx.clearRect(0, 0, 286, 300);
    ctx.fillStyle = p.fond; ctx.beginPath(); ctx.roundRect(0, 0, 286, 300, 14); ctx.fill(); dessinerApercu(cv, p, 18, 22, 44, 8);
    ctx.fillStyle = p.accent; ctx.beginPath(); ctx.roundRect(18, 242, 250, 42, 10); ctx.fill();
    ctx.fillStyle = p.sur_accent; ctx.font = `600 14px ${getComputedStyle(document.body).getPropertyValue("--f-texte")}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("Bouton principal", 143, 264);
  }
  ecran(entete("", () => Socle.themes()), h("div", { style: { padding: "0 4vw 30px" } },
    h("div.titre", { style: { fontSize: "46px", margin: "0 0 20px" } }, "Créer mon thème"),
    h("div.ligne", { style: { alignItems: "flex-start", gap: "24px", flexWrap: "wrap" } },
      h("div.panneau", { style: { width: "280px" } }, h("div.gras", { style: { fontSize: "17px", marginBottom: "10px" } }, "Couleurs"), lignes),
      h("div.panneau.centre", { style: { width: "330px" } }, h("div.caps", {}, "Aperçu"), cv),
      h("div.panneau", {}, picker, h("div.t2", { style: { margin: "14px 0 4px", fontSize: "13px" } }, "Code hexadécimal"), hex, h("div.t2", { style: { margin: "14px 0 4px", fontSize: "13px" } }, "Nom du thème"), nom)),
    h("div.ligne", { style: { gap: "12px", marginTop: "24px" } },
      bouton("Enregistrer", () => { const n = nom.value.trim().toUpperCase(); if (!n) return;
        if (Socle.THEMES[n] && Socle.THEMES[n].type !== "PERSO") return informer("Ce nom est déjà celui d'un thème intégré. Choisis-en un autre.", "Nom déjà pris"); Socle.THEMES[n] = Object.assign({}, cur);
        Socle.config.maj({ custom_themes: Object.fromEntries(Object.entries(Socle.THEMES).filter(([, t]) => t.type === "PERSO")) }); Socle.changerTheme(n); Socle.themes(n); }, { largeur: 200, hauteur: 50 }),
      bouton("Annuler", () => Socle.themes(), { largeur: 160, hauteur: 50, variante: "discret" }))));
  hex.value = cur[sel]; picker.set(cur[sel]); rafraichir();
}
function nuancier(onchange) {
  const sv = h("canvas", { width: 200, height: 150, style: { cursor: "crosshair", borderRadius: "6px", display: "block" } });
  const hu = h("canvas", { width: 200, height: 20, style: { cursor: "pointer", borderRadius: "6px", display: "block", marginTop: "10px" } });
  const e = h("div", {}, sv, hu); let H = 0, S = 1, V = 1;
  const hsvHex = (hh, s, v) => { const f = n => { const k = (n + hh * 6) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return Socle.couleurs.rgbHex([f(5), f(3), f(1)].map(x => x * 255)); };
  function dessiner() {
    const c = sv.getContext("2d"); c.fillStyle = hsvHex(H, 1, 1); c.fillRect(0, 0, 200, 150);
    let g = c.createLinearGradient(0, 0, 200, 0); g.addColorStop(0, "#fff"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(0, 0, 200, 150);
    g = c.createLinearGradient(0, 0, 0, 150); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "#000"); c.fillStyle = g; c.fillRect(0, 0, 200, 150);
    c.strokeStyle = V > 0.5 ? "#000" : "#fff"; c.lineWidth = 2; c.beginPath(); c.arc(S * 200, (1 - V) * 150, 6, 0, 7); c.stroke();
    const k = hu.getContext("2d"); for (let x = 0; x < 200; x++) { k.fillStyle = hsvHex(x / 200, 1, 1); k.fillRect(x, 0, 1, 20); }
    k.strokeStyle = "#fff"; k.lineWidth = 2; k.strokeRect(H * 200 - 2, 1, 4, 18);
  }
  const glisser = (cible, f) => { let actif = false; const m = ev => { const r = cible.getBoundingClientRect(); f(Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (ev.clientY - r.top) / r.height))); dessiner(); onchange(hsvHex(H, S, V)); };
    cible.addEventListener("pointerdown", ev => { actif = true; cible.setPointerCapture(ev.pointerId); m(ev); }); cible.addEventListener("pointermove", ev => actif && m(ev)); cible.addEventListener("pointerup", () => actif = false); };
  glisser(sv, (x, y) => { S = x; V = 1 - y; }); glisser(hu, x => { H = x; });
  e.set = hex => { try { const [r, g, b] = Socle.couleurs.hexRgb(hex).map(v => v / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; V = mx; S = mx ? d / mx : 0;
    H = !d ? H : mx === r ? ((g - b) / d + 6) % 6 / 6 : mx === g ? ((b - r) / d + 2) / 6 : ((r - g) / d + 4) / 6; dessiner(); } catch (e) {} };
  dessiner(); return e;
}
Socle.nommerEcran(Socle.themes, "Thèmes");

/* ---- retour du téléphone : revient à l'écran précédent (ou demande confirmation en partie) au lieu de fermer la page */
let retourInstalle = false;
function installerRetour() {
  if (retourInstalle) return; retourInstalle = true;
  const armer = () => { if (!history.state || history.state.socle !== 1) history.pushState({ socle: 1 }, ""); };
  addEventListener("pointerdown", armer, { once: true, capture: true });
  addEventListener("keydown", armer, { once: true, capture: true });
  addEventListener("popstate", () => {
    if (history.state && history.state.socle === 1) return;  // avance : rien à faire
    // ce qui est ouvert par-dessus l'écran se ferme d'abord : fenêtre, tiroir (ceux des jeux aussi), chat du téléphone ; avec sa propre fermeture : element.fermer, ou son bouton
    const ouvert = [...document.querySelectorAll(".voile:not(.cache), .tiroir:not(.cache)")].pop(), chat = Socle.Chat && Socle.Chat.ouvert && !Socle.Chat.pc();
    if (Socle.enAccueil && !ouvert) { history.back(); return; }  // sur l'accueil : le retour quitte vraiment la page
    armer();
    if (ouvert) { const d = ouvert.querySelector(".dlg-non") || ouvert.querySelector(".dlg-oui") || ouvert.querySelector('button[aria-label="Fermer"]'); if (ouvert.fermer) ouvert.fermer(); else if (d) d.click(); else ouvert.classList.add("cache"); return; }
    if (chat) { Socle.Chat.basculer(false); return; }
    const b = document.querySelector('button.icone[aria-label="Retour"], button.icone[aria-label="Quitter"]');
    const suite = () => { if (b) b.click(); else Socle.accueil(); };
    if (Socle.enJeu && Socle.quitterJeu) { Socle.quitterJeu(); return; }  // le jeu demande lui-même la confirmation
    if (Socle.enJeu) { confirmer("Quitter la partie ?", "La partie en cours sera perdue.", "Quitter").then(ok => ok && suite()); return; }
    suite();
  });
}
})();
if (typeof module !== "undefined") module.exports = Socle;
