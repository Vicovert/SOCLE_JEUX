/* Socle — statistiques : stockage des dernières parties d'un jeu (<cle> = { parties: [...] }, les plus récentes d'abord, 500 au plus ;
   la clé se synchronise avec le compte si le jeu la déclare dans demarrer({ synchro: [cle] })) et page « Statistiques » commune
   (liste de groupes, une ligne par statistique : icône, intitulé, valeur à droite ; dernières parties). Chaque jeu calcule ses chiffres.
   Socle.Stats.lire(cle) → { parties } · enregistrer(cle, partie, { max, id }) (id : une partie déjà vue, même id, n'est pas comptée deux fois)
   Socle.Stats.page({ titre?, retour?, nomRetour?, groupes: [{ titre, lignes: [{ icone?, nom, valeur, desc? }] }],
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
        const e = h("div.rg-l" + (l.onclick ? ".hist-l" : ""), {}, h("div.rg-t", {}, h("div.rg-n", {}, l.nom), l.desc ? h("div.rg-d", {}, l.desc) : null), val(l.valeur));
        if (l.onclick) e.onclick = l.onclick; return e; }))
        : [h("div.rg-gt", {}, o.historique.titre), h("div.rg-carte", {}, h("div.rg-l", {}, h("div.rg-d", {}, o.historique.vide || "Aucune partie pour le moment.")))];
    }
    ecran(entete("", o.retour || Socle.accueil, null, o.nomRetour || "Accueil"), h("div.rg.page-stats", {}, h("div.rg-titre", {}, o.titre || "Statistiques"), ...blocs, ...hist));
  }
  Socle.Stats = { lire, enregistrer, page, nombre };
})();
if (typeof module !== "undefined") module.exports = Socle.Stats;
