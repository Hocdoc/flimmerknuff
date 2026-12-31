// Offline spielen. Liste und Version setzt der Build ein, siehe vite.config.ts.
const FILES = __FILES__;
// Der Speicher gilt für die ganze Adresse, also auch für andere Seiten dort: nur eigene Namen anfassen.
const PREFIX = "flimmerknuff-";
const CACHE = PREFIX + __VERSION__;
/** So lange darf das Netz brauchen, bevor die gespeicherte Seite erscheint. */
const PATIENCE = 3000;

addEventListener("install", (e) => {
  // reload: am Zwischenspeicher des Browsers vorbei, sonst käme nach einer Veröffentlichung noch die alte Seite.
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" }))))
      .then(() => skipWaiting()),
  );
});

addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith(PREFIX) && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => clients.claim()),
  );
});

// ignoreVary: Manche Server liefern „Vary: Origin“, dann fände der Browser die Schriften und das Skript nicht wieder.
const stored = async (request) => (await caches.open(CACHE)).match(request, { ignoreSearch: true, ignoreVary: true });

/** Seiten zuerst aus dem Netz, damit neue Versionen sofort da sind. */
async function page(request) {
  const net = fetch(request);
  const slow = new Promise((done) => setTimeout(done, PATIENCE)).then(() => stored(request));
  try {
    return (await Promise.race([net, slow])) ?? (await net);
  } catch {
    return (await stored(request)) ?? Response.error();
  }
}

addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET" || !request.url.startsWith(registration.scope)) return;
  e.respondWith(request.mode === "navigate" ? page(request) : stored(request).then((hit) => hit ?? fetch(request)));
});
