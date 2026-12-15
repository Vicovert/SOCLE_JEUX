/* Socle — notifications dans le service worker du jeu : importScripts("socle/sw_notifs.js") (chemin relatif au service worker).
   Affiche les notifications envoyées par le serveur (serveur/notifs), même appli fermée ; une notification touchée ouvre le jeu
   (ou l'appli déjà ouverte, qui ouvre la bonne page : message { socle: "ouvrir", lien }). */
self.addEventListener("push", e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) {}
  e.waitUntil(self.registration.showNotification(d.titre || "Jeux", { body: d.texte || "", icon: "icones/icone-192.png", badge: "icones/badge-96.png",
    tag: d.etiquette || "socle", renotify: true, data: { lien: d.lien || "" } }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close(); const lien = (e.notification.data || {}).lien || "";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(l => {
    const c = l.find(x => x.url.startsWith(self.registration.scope));
    if (c) { c.postMessage({ socle: "ouvrir", lien }); return c.focus(); }  // jeu déjà ouvert : il ouvre la bonne page
    return self.clients.openWindow(self.registration.scope + lien);
  }));
});
