/* Faux serveur Firebase pour les tests (jamais en ligne) : base REST + flux (EventSource) qui appliquent les vraies règles
   (base.js), et faux service de connexion (identitytoolkit / securetoken) repris du faux serveur de SMOUT (tests/fb_regles.py).
   Usage : node tests/fb/serveur.js <port> <règles.json> [données.json]
   Adresses : /<chemin>.json?auth=tok-<uid> (base) ; /v1/accounts:signUp|signInWithPassword|sendOobCode ; /v1/token.
   Administration (tests) : GET /__admin, POST /__reset, POST /__ecrire?chemin=a/b (corps = valeur, sans règles),
   POST /__vieillir?ms=… (recule les heures vu/maj/t/last_seen), GET /__comptes,
   POST /__compte?email=&mdp=&uid= (compte existant, ex. joueur de SMOUT), POST /__perimer?uid= (le jeton de ce joueur est refusé jusqu'à son renouvellement). */
"use strict";
const http = require("http"), fs = require("fs");
const { creer } = require("./base");

function demarrer({ port = 0, regles, donnees = {} } = {}) {
  const base = creer({ regles, donnees });
  const COMPTES = new Map();  // e-mail → { mdp, uid }
  const EMIS = new Set();     // jetons de rafraîchissement valides
  const PERIMES = new Set();  // joueurs dont le jeton est périmé pour le serveur
  let n = 0;
  const flux = new Set();
  const notifier = () => { for (const f of flux) f(); };

  const serveur = http.createServer((req, res) => {
    const u = new URL(req.url, "http://x");
    const rep = (code, obj) => { const b = JSON.stringify(obj); res.writeHead(code, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }); res.end(b); };
    if (req.method === "OPTIONS") { res.writeHead(204, { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "*", "Access-Control-Allow-Headers": "*" }); return res.end(); }
    let corps = ""; req.on("data", c => corps += c); req.on("end", () => {
      try { traiter(u, req, res, corps, rep); } catch (e) { rep(500, { error: String(e) }); }
    });
  });

  function traiter(u, req, res, corps, rep) {
    const p = u.pathname;
    // ---- administration
    if (p === "/__admin") return rep(200, base.tout());
    if (p === "/__comptes") return rep(200, Object.fromEntries([...COMPTES].map(([e, c]) => [e, c.uid])));
    if (p === "/__reset") { base.remplacer({}); COMPTES.clear(); EMIS.clear(); notifier(); return rep(200, true); }
    if (p === "/__compte") { const e = String(u.searchParams.get("email")).toLowerCase(); COMPTES.set(e, { mdp: u.searchParams.get("mdp"), uid: u.searchParams.get("uid") }); return rep(200, true); }
    if (p === "/__perimer") { PERIMES.add(u.searchParams.get("uid")); return rep(200, true); }
    if (p === "/__ecrire") { base.admin(String(u.searchParams.get("chemin") || "").split("/").filter(Boolean), corps ? JSON.parse(corps) : null); notifier(); return rep(200, true); }
    if (p === "/__vieillir") {
      const ms = Number(u.searchParams.get("ms")) || 0, d = base.tout();
      const v = n => { if (n && typeof n === "object") for (const k of Object.keys(n)) { if (["vu", "maj", "t", "last_seen"].includes(k) && typeof n[k] === "number") n[k] -= ms; else v(n[k]); } };
      v(d); base.remplacer(d); notifier(); return rep(200, true);
    }
    // ---- connexion (identitytoolkit, securetoken)
    if (p.startsWith("/v1/")) {
      let c = {}; try { c = JSON.parse(corps || "{}"); } catch (e) {}
      const err = m => rep(400, { error: { code: 400, message: m } });
      const jeton = (uid, x = {}) => { EMIS.add("r-" + uid); rep(200, Object.assign({ idToken: "tok-" + uid, refreshToken: "r-" + uid, localId: uid, expiresIn: "3600" }, x)); };
      if (p === "/v1/token") {
        const r = new URLSearchParams(corps).get("refresh_token") || "";
        if (EMIS.has(r)) { const uid = r.slice(2); PERIMES.delete(uid); return rep(200, { id_token: "tok-" + uid, refresh_token: r, user_id: uid, expires_in: "3600" }); }
        return rep(400, { error: { message: "INVALID_REFRESH_TOKEN" } });
      }
      const email = String(c.email || "").trim().toLowerCase();
      if (p === "/v1/accounts:sendOobCode") return email.includes("@") ? rep(200, { email }) : err("INVALID_EMAIL");
      if (p === "/v1/accounts:signInWithPassword") {
        if (!email.includes("@")) return err("INVALID_EMAIL");
        const k = COMPTES.get(email); if (!k || k.mdp !== String(c.password)) return err("INVALID_LOGIN_CREDENTIALS");
        return jeton(k.uid, { email, registered: true });
      }
      if (p === "/v1/accounts:signUp") {
        if (c.idToken && "password" in c) {  // rattachement du joueur anonyme à l'e-mail (même uid)
          const uid = String(c.idToken).slice(4);
          if (!email.includes("@") || !email.split("@")[1].includes(".")) return err("INVALID_EMAIL");
          if (String(c.password).length < 6) return err("WEAK_PASSWORD : Password should be at least 6 characters");
          if (COMPTES.has(email) && COMPTES.get(email).uid !== uid) return err("EMAIL_EXISTS");
          COMPTES.set(email, { mdp: String(c.password), uid }); return jeton(uid, { email });
        }
        return jeton(`uid${String(++n).padStart(3, "0")}`);  // joueur anonyme
      }
      return err("OPERATION_NOT_ALLOWED");
    }
    // ---- base
    const ch = decodeURIComponent(p).replace(/\.json$/, "").split("/").filter(Boolean);
    const tok = u.searchParams.get("auth") || "", uid = tok.startsWith("tok-") ? tok.slice(4) : null;
    if (PERIMES.has(uid)) return rep(401, { error: "Auth token is expired" });
    if (req.method === "GET") {
      if (!base.peutLire(uid, ch)) return rep(401, { error: "Permission denied" });
      if ((req.headers.accept || "").includes("text/event-stream")) return ouvrirFlux(res, ch, uid);
      return rep(200, base.lire(ch));
    }
    let val = null; try { val = corps ? JSON.parse(corps) : null; } catch (e) { return rep(400, { error: "Invalid data" }); }
    let ecritures;
    if (req.method === "PUT") ecritures = [[ch, val]];
    else if (req.method === "DELETE") ecritures = [[ch, null]];
    else if (req.method === "PATCH") ecritures = Object.entries(val || {}).map(([k, v]) => [ch.concat(k.split("/").filter(Boolean)), v]);
    else return rep(405, { error: "méthode" });
    const r = base.ecrire(uid, ecritures);
    if (!r.ok) { if (process.env.FB_JOURNAL) console.error("REFUS", req.method, "/" + ch.join("/"), uid, r.raison); return rep(401, { error: "Permission denied" }); }
    notifier();
    rep(200, req.method === "PATCH" ? Object.fromEntries(ecritures.map(([c]) => [c.slice(ch.length).join("/"), base.lire(c)])) : base.lire(ch));
  }

  function ouvrirFlux(res, ch, uid) {
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "Access-Control-Allow-Origin": "*" });
    let avant = JSON.stringify(base.lire(ch));
    const ev = (nom, d) => res.write(`event: ${nom}\ndata: ${JSON.stringify(d)}\n\n`);
    ev("put", { path: "/", data: JSON.parse(avant) });
    const f = () => {
      if (!base.peutLire(uid, ch)) { ev("cancel", null); return fermer(); }
      const maint = JSON.stringify(base.lire(ch)); if (maint === avant) return;
      avant = maint; ev("put", { path: "/", data: JSON.parse(maint) });
    };
    const garde = setInterval(() => ev("keep-alive", null), 15000);
    const fermer = () => { flux.delete(f); clearInterval(garde); try { res.end(); } catch (e) {} };
    flux.add(f); res.on("close", fermer);
  }

  return new Promise(ok => serveur.listen(port, "127.0.0.1", () => ok({ port: serveur.address().port, base, fermer: () => serveur.close(), serveur })));
}

if (require.main === module) {
  const [port, fr, fd] = process.argv.slice(2);
  demarrer({ port: Number(port) || 0, regles: JSON.parse(fs.readFileSync(fr, "utf8")), donnees: fd ? JSON.parse(fs.readFileSync(fd, "utf8")) : {} })
    .then(s => console.log(`faux Firebase prêt sur le port ${s.port}`));
}
module.exports = { demarrer };
