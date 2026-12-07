/* ====================================================================
   Just do - Service Worker (v1.1.0)
   Réseau d'abord : on demande toujours le fichier au serveur,
   la copie du cache ne sert que hors ligne.
   ==================================================================== */
const CACHE_NAME = 'justdo-cache-v1.1.0-r1';
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './methodes.css',
  './rangs.css',
  './compte.css',
  './planning.css',
  './accueil.css',
  './maj.css',
  './anim.css',
  './fx.css',
  './app.js',
  './pomodoro.js',
  './methodes.js',
  './rangs.js',
  './compte.js',
  './planning.js',
  './accueil.js',
  './maj.js',
  './mobile.js',
  './fx.js',
  './logo-square.png',
  './logo.jpg',
  './manifest.json'
];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS))
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.map(k => (k !== CACHE_NAME ? caches.delete(k) : null))
    )).then(() => self.clients.claim())
  );
});

/* Reseau d'abord, mais si le reseau met plus de NET_TIMEOUT ms a
   repondre et qu'une copie existe, on sert la copie. La reponse
   reseau finit quand meme de mettre le cache a jour en arriere-plan. */
const NET_TIMEOUT = 3000;

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const net = fetch(req, { cache: 'no-cache' }).then(res => {
    if (res.ok) {
      const copy = res.clone();
      return caches.open(CACHE_NAME)
        .then(c => c.put(req, copy))
        .catch(() => {})
        .then(() => res);
    }
    return res;
  });
  const fromCache = () => caches.match(req, { ignoreSearch: true });

  e.respondWith(new Promise(resolve => {
    let done = false;
    const give = r => { if (!done && r) { done = true; resolve(r); } };
    const timer = setTimeout(() => { fromCache().then(give); }, NET_TIMEOUT);
    net.then(res => {
      clearTimeout(timer);
      give(res);
    }).catch(() => {
      clearTimeout(timer);
      fromCache().then(c => give(c || Response.error()));
    });
  }));
  e.waitUntil(net.catch(() => {}));
});

/* fin de sw.js */