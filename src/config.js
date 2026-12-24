/* Socle — réglages enregistrés dans le navigateur, et thème (appliquerTheme repris de SMOUT).
   Clés : <jeu>_config (réglages d'un jeu, thème et thèmes perso compris : un thème par jeu) ; socle_config (avant le choix du jeu).
   Un stockage absent, plein ou corrompu ne fait jamais planter : on retombe sur les valeurs par défaut. */
"use strict";
var Socle = globalThis.Socle = globalThis.Socle || {};
(function () {
  const apres = [];
  function lecteur(cle) {
    return () => { try { const v = JSON.parse(localStorage.getItem(cle)); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch (e) { return {}; } };
  }
  function ecriveur(cle, lire, notifier) {
    return v => {
      const c = Object.assign(lire(), v);
      try { localStorage.setItem(cle, JSON.stringify(c)); } catch (e) {}
      if (notifier) for (const f of apres) { try { f(Object.keys(v)); } catch (e) {} }
      return c;
    };
  }
  const lire = lecteur("socle_config");
  Socle.config = { lire, maj: ecriveur("socle_config", lire, true), apresMaj: f => { apres.push(f); } };
  // au démarrage d'un jeu, le thème est enregistré avec ses réglages (un thème par jeu, jamais commun)
  Socle.choisirJeu = id => { const l = lecteur(id + "_config"); Socle.config = { lire: l, maj: ecriveur(id + "_config", l, true), apresMaj: Socle.config.apresMaj }; };
  Socle.configJeu = jeu => { const l = lecteur(jeu + "_config"); return { lire: l, maj: ecriveur(jeu + "_config", l, false) }; };

  Socle.P = {}; Socle.themeActuel = null;
  // thème perso : complété avec le thème par défaut (un thème perso peut être incomplet), jamais confondu avec un thème intégré
  Socle.themePerso = nom => Object.assign({}, Socle.THEMES[Socle.THEME_DEFAUT], (Socle.config.lire().custom_themes || {})[nom], { type: "PERSO" });
  Socle.chargerTheme = () => {
    const c = Socle.config.lire();
    for (const n of Object.keys(Socle.THEMES)) if (Socle.THEMES[n].type === "PERSO") delete Socle.THEMES[n];   // supprimé sur un autre appareil : il ne doit pas revenir par celui-ci
    for (let n of Object.keys(c.custom_themes || {})) {
      const nom = Socle.THEMES[n] && Socle.THEMES[n].type !== "PERSO" ? n + " PERSO" : n;
      Socle.THEMES[nom] = Socle.themePerso(n);
    }
    Socle.themeActuel = Socle.THEMES[c.theme] ? c.theme : Socle.THEME_DEFAUT;
    Socle.appliquerTheme(Socle.themeActuel);
  };
  Socle.appliquerTheme = nom => {
    Socle.P = Socle.couleurs.calculerPalette(Socle.THEMES[nom] || Socle.THEMES[Socle.THEME_DEFAUT]);
    const r = document.documentElement.style;
    for (const [k, v] of Object.entries(Socle.P)) if (typeof v === "string") r.setProperty("--" + k.replace(/_/g, "-"), v);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", Socle.P.fond);
  };
  Socle.changerTheme = (nom, sauver = true) => { Socle.themeActuel = nom; Socle.appliquerTheme(nom); if (sauver) Socle.config.maj({ theme: nom }); };
})();
if (typeof module !== "undefined") module.exports = Socle;
