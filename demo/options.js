/* Faux jeu des options du socle 1.5 (sert aux tests) : ?mode=brancher (sans écrans), ?mode=sans-retour (demarrer({ retour: false })),
   ?mode=reunir (sans fusionner ni synchroCles : réunion automatique de deux appareils, avec des statistiques opt_stats), ?mode=fusionner (réunion du
   socle, reunir: true, complétée par fusionner(), sans synchroCles : comme RÉMOMY), sinon demarrer normal. Options du jeu : amis { statut, actions, ouvrir, sections, notifications, bandeau, profil }, synchroCles,
   fusionner, reprise. L'état à observer est dans window.OPT. */
const { h } = Socle.dom;
const q = new URLSearchParams(location.search);
window.OPT = { ouverts: [], bandeau: q.get("bandeau") === "1", salon: q.get("salon") || "", notifs: Number(q.get("notifs") || 0) };
const JEU = {
  id: "opt", nom: "OPT", version: "0.0", logo: () => h("div.titre", {}, "OPT"),
  entrees: [{ titre: "Entrée", action: () => {} }],
  synchroCles: ["a", "b", "jour"],
  fusionner: (local, compte) => {
    const maj = {};
    for (const c of ["a", "b"]) maj[c] = c in compte ? compte[c] : null;
    maj.jour = (local.jour || "") > (compte.jour || "") ? local.jour : compte.jour;   // un jour déjà joué sur l'appareil reste joué
    if (compte.deblocage) maj.vu_deblocage = compte.deblocage;                          // champ du compte hors synchroCles
    return maj;
  },
  reprise: { chemin: uid => "/opt_ancien/comptes/" + uid },
  amis: {
    statut: p => p && p.salon ? [`Dans un salon · ${p.salon}`, "jeu", true] : null,
    actions: (uid, p) => p && p.salon ? h("button.btn.rejoindre-ami", { onclick: () => OPT.ouverts.push("rejoindre:" + p.salon) }, "Rejoindre") : null,
    ouvrir: (uid, p) => OPT.ouverts.push("fiche:" + (p.pseudo || "?")),
    sections: () => h("div.section-jeu", {}, "Invitations du jeu"),
    notifications: () => OPT.notifs,
    bandeau: () => OPT.bandeau,
    profil: () => ({ salon: OPT.salon }),
  },
};
const mode = q.get("mode");
if (mode === "reunir") { delete JEU.synchroCles; delete JEU.fusionner; delete JEU.reprise; JEU.synchro = ["opt_stats"]; }
if (mode === "fusionner") {   // le jour le plus récent des deux appareils l'emporte, le reste est réuni par le socle
  delete JEU.synchroCles; delete JEU.reprise; JEU.reunir = true;
  JEU.fusionner = (local, compte, infos) => { const o = infos.defaut(); if (!infos.autreJoueur) o.jour = [local.jour || "", compte.jour || ""].sort().pop() || null; return o; };
}
if (mode === "brancher") Socle.brancher(JEU);
else Socle.demarrer(mode === "sans-retour" ? Object.assign({ retour: false }, JEU) : JEU);
