/* Socle — chat de salon (demande de SMOUT, validée par Victor le 16/12/2026), commun aux jeux. Un seul fil par salon, du début à la fin :
   salle d'attente, partie, résultats. Données : <jeu>/lobbies/<code>/chat/<id> = { uid, pseudo, texte, t } (les 50 derniers sont gardés).
   Un jeu l'active avec Socle.demarrer({ multi: { chat: true | { filtrer?, rapides?, bas?, droite?, haut? } } }) :
   - filtrer(texte) → null | "raison" : appelé avant l'envoi d'un texte libre (les messages rapides n'y passent pas) ;
   - rapides : messages rapides (par défaut « Bien joué », « GG », « Allez ! », « Revanche ? ») ;
   - bas, droite : place du bouton sur téléphone, en pixels (par défaut 14 et 14) ; haut : place de la bulle des messages reçus (par défaut 10).
   Grand écran : panneau fixe à droite (290 px), le jeu se décale à sa gauche. Téléphone : bouton 💬 avec pastille de messages non lus, fil
   ouvert par le bas (60 % de l'écran), bulle de 4 s à l'arrivée d'un message chat fermé. Spectateurs : lecture seule. */
"use strict";
(function () {
const { h } = Socle.dom, FB = Socle.FB;
const RAPIDES = ["Bien joué", "GG", "Allez !", "Revanche ?"], GARDES = 50, MAX_CAR = 120, ANTISPAM_MS = 2000, BULLE_MS = 4000;
const opts = () => { const c = (Socle.jeu && Socle.jeu.multi || {}).chat; return c ? (c === true ? {} : c) : null; };
const M = () => Socle.Salons;
const chemin = code => `/${Socle.jeu.id}/lobbies/${code}/chat`;

const C = Socle.Chat = {
  code: "", messages: [], locaux: new Map(), connus: null, ouvert: false, nonLus: 0, dernierEnvoi: 0, racine: null, boucle: null, lecture: 0, signature: "",

  // messages du salon : flux temps réel déjà ouvert par les salons, sinon relecture toutes les 3 s ; null : rien de neuf (ou pas de réponse), le fil reste
  async lire() {
    const m = M(), f = m.flux;
    if (f && f.pret && f.code === this.code) return f.data && f.data.chat || {};
    if (Date.now() - this.lecture < 3000) return null;
    this.lecture = Date.now(); const r = await FB.req("GET", chemin(this.code)); return r.ok ? r.data || {} : null;
  },
  mettreAJour(brut) {
    const l = Object.entries(brut || {}).filter(([, v]) => v && typeof v.texte === "string").map(([id, v]) => ({ id, uid: v.uid, pseudo: v.pseudo, texte: v.texte, t: +v.t || 0 }));
    for (const [id, v] of this.locaux) { if (brut && brut[id]) this.locaux.delete(id); else l.push(v); }
    l.sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1));
    this.messages = l.slice(-GARDES);
    if (!this.connus) { this.connus = new Set(this.messages.map(x => x.id)); this.dessiner(); return; }   // premier relevé : rien de nouveau à signaler
    const nouveaux = this.messages.filter(x => !this.connus.has(x.id));
    nouveaux.forEach(x => this.connus.add(x.id));
    const autres = nouveaux.filter(x => x.uid !== FB.uid);
    if (autres.length && !this.ouvert && !this.pc()) { this.nonLus += autres.length; this.bulle(autres[autres.length - 1]); }
    this.dessiner();
  },
  pc() { return window.matchMedia && matchMedia("(min-width: 1100px)").matches; },

  monter() {
    if (this.racine) return;
    const o = opts() || {}, rapides = o.rapides || RAPIDES;
    const liste = h("div.chat-liste"), champ = h("input.chat-champ", { type: "text", maxLength: MAX_CAR, placeholder: "Écrire un message…", autocomplete: "off", enterkeyhint: "send" });
    const err = h("div.chat-err"), envoi = h("button.chat-envoyer", { type: "button", "aria-label": "Envoyer", onclick: () => this.envoyer(champ.value, true) }, "➤");
    champ.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); this.envoyer(champ.value, true); } });
    const fermer = h("button.chat-fermer", { type: "button", "aria-label": "Fermer le chat", onclick: () => this.basculer(false) }, "✕");
    const rap = h("div.chat-rapides", {}, ...rapides.map(t => h("button.chat-rapide", { type: "button", onclick: () => this.envoyer(t, false) }, t)));
    const saisie = h("div.chat-saisie", {}, champ, envoi);
    const lectureSeule = h("div.chat-lecture-seule.cache", {}, "Tu regardes : le chat est en lecture seule.");
    const panneau = h("div.chat", { role: "complementary", "aria-label": "Chat du salon" }, h("div.chat-titre", {}, h("span", {}, "💬 Chat du salon"), fermer), liste, err, rap, saisie, lectureSeule);
    const pastille = h("span.chat-pastille.cache");
    const bouton = h("button.chat-bouton", { type: "button", "aria-label": "Ouvrir le chat", onclick: () => this.basculer(true) }, "💬", pastille);
    const voile = h("div.chat-voile.cache", { onclick: () => this.basculer(false) });
    const bulle = h("div.chat-bulle.cache");
    const racine = h("div.chat-racine", {}, voile, panneau, bouton, bulle);
    if (o.bas != null) racine.style.setProperty("--chat-bas", o.bas + "px"); if (o.droite != null) racine.style.setProperty("--chat-droite", o.droite + "px"); if (o.haut != null) racine.style.setProperty("--chat-haut", o.haut + "px");
    document.body.append(racine); document.body.classList.add("chat-actif");
    this.racine = racine; this.el = { liste, champ, err, rap, saisie, lectureSeule, pastille, bouton, voile, bulle, panneau };
    this.dessiner();
  },
  demonter() {
    if (!this.racine) return;
    this.racine.remove(); this.racine = null; this.el = null; this.ouvert = false; this.nonLus = 0; this.connus = null; this.messages = []; this.locaux.clear(); this.lecture = 0; this.signature = ""; this.vuVisible = false; this.dernierId = "";
    document.body.classList.remove("chat-actif", "chat-ouvert");
  },
  basculer(v) {
    if (!this.racine) return; this.ouvert = v; if (v) this.nonLus = 0;
    document.body.classList.toggle("chat-ouvert", v); this.dessiner();
    if (v) { this.el.bulle.classList.add("cache"); if (!this.pc()) setTimeout(() => this.el.champ.focus(), 50); }
  },
  bulle(m) {
    const b = this.el && this.el.bulle; if (!b) return;
    b.replaceChildren(h("b", {}, Socle.capitaliser(m.pseudo || "?")), " · " + m.texte); b.classList.remove("cache");
    clearTimeout(this.minuteurBulle); this.minuteurBulle = setTimeout(() => b.classList.add("cache"), BULLE_MS);
  },
  dessiner() {
    const e = this.el; if (!e) return;
    const lecture = !!M().spectateur, visible = this.ouvert || this.pc();
    e.panneau.classList.toggle("ouvert", this.ouvert); e.voile.classList.toggle("cache", !this.ouvert || this.pc());
    e.bouton.classList.toggle("cache", this.ouvert);
    e.pastille.classList.toggle("cache", !this.nonLus); e.pastille.textContent = this.nonLus > 9 ? "9+" : String(this.nonLus);
    e.saisie.classList.toggle("cache", lecture); e.rap.classList.toggle("cache", lecture); e.lectureSeule.classList.toggle("cache", !lecture);
    document.body.classList.toggle("chat-pc", this.pc());
    const sig = this.messages.map(m => m.id).join(",") + "|" + visible;
    if (sig === this.signature) return; this.signature = sig;
    // on descend au dernier message à l'ouverture, après le sien, ou si on était déjà en bas ; en train de relire le haut du fil, on y reste
    const y = e.liste.scrollTop, dernier = this.messages[this.messages.length - 1], mien = !!dernier && dernier.uid === FB.uid && dernier.id !== this.dernierId;
    const bas = e.liste.scrollHeight - y - e.liste.clientHeight < 60 || (visible && !this.vuVisible) || mien;
    this.vuVisible = visible; this.dernierId = dernier && dernier.id;
    e.liste.replaceChildren(...(this.messages.length ? this.messages.map(m => {
      const moi = m.uid === FB.uid;
      return h("div.chat-msg" + (moi ? ".moi" : ""), {}, moi ? null : h("div.chat-qui", {}, Socle.capitaliser(m.pseudo || "?")), h("div.chat-texte", {}, m.texte));
    }) : [h("div.chat-vide", {}, "Aucun message pour l'instant.")]));
    e.liste.scrollTop = bas ? e.liste.scrollHeight : y;
  },
  async envoyer(texte, libre) {
    const e = this.el; if (!e || M().spectateur) return;
    texte = String(texte || "").trim().slice(0, MAX_CAR); if (!texte) return;
    const montrer = m => { clearTimeout(this.minuteurErr); e.err.textContent = m || ""; }, reste = ANTISPAM_MS - (Date.now() - this.dernierEnvoi);
    if (reste > 0) { montrer("Doucement : un message toutes les 2 secondes."); this.minuteurErr = setTimeout(() => montrer(""), reste); return; }
    if (libre && opts() && typeof opts().filtrer === "function") { let r = null; try { r = opts().filtrer(texte); } catch (x) {} if (r) return montrer(r); }
    montrer(""); this.dernierEnvoi = Date.now(); if (libre) e.champ.value = "";
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 5), code = this.code;
    this.locaux.set(id, { id, uid: FB.uid, pseudo: Socle.pseudo().slice(0, 30), texte, t: Date.now() });
    this.connus && this.connus.add(id); this.mettreAJour(this.derniers || {});
    const ok = await FB.ok("PUT", `${chemin(code)}/${id}`, { uid: FB.uid, pseudo: Socle.pseudo().slice(0, 30), texte, t: { ".sv": "timestamp" } });
    if (!ok) { this.locaux.delete(id); this.mettreAJour(this.derniers || {}); montrer("Message non envoyé : vérifie ta connexion."); return; }
    // on ne garde que les 50 derniers messages
    const l = Object.entries(this.derniers || {}).filter(([, v]) => v && v.t).sort((a, b) => a[1].t - b[1].t);
    if (l.length + 1 > GARDES) for (const [vieux] of l.slice(0, l.length + 1 - GARDES)) FB.ok("DELETE", `${chemin(code)}/${vieux}`);
  },
  // surveille le salon : monte le chat à l'entrée dans un salon, le retire à la sortie
  demarrer() {
    if (this.boucle) return;
    this.boucle = setInterval(async () => {
      const code = M() && M().lobby;
      if (!opts() || !code) { if (this.code) this.code = ""; return this.demonter(); }
      if (code !== this.code) { this.demonter(); this.code = code; }
      this.monter();
      const brut = await this.lire(); if (brut === null || this.code !== code) return;
      this.derniers = brut; this.mettreAJour(brut);
    }, 1000);
    addEventListener("resize", () => this.dessiner());
  },
};
Socle.Chat.demarrer();
})();
