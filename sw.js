/* ====================================================================
   Just do - Service Worker
   Réseau d'abord : on demande toujours le fichier au serveur,
   la copie du cache ne sert que hors ligne.
   ==================================================================== */
const CACHE_NAME = 'justdo-cache-v1.12.0-r1';
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './methodes.css',
  './rangs.css',
  './compte.css',
  './ui.css',
  './planning.css',
  './accueil.css',
  './maj.css',
  './voeu.css',
  './orga.css',
  './bilan.css',
  './classement.css',
  './anim.css',
  './loader.js',
  './serie.js',
  './app.js',
  './sonneries.js',
  './export.js',
  './pomodoro.js',
  './methodes.js',
  './classement.js',
  './progres.js',
  './rangs.js',
  './compte.js',
  './planning.js',
  './examen.js',
  './bilan.js',
  './accueil.js',
  './maj.js',
  './mesure.js',
  './notif.js',
  './citations.js',
  './duo.js',
  './duo.css',
  './depart.js',
  './focus.js',
  './raccourcis.js',
  './rebours.js',
  './succes.js',
  './grille.js',
  './grille.css',
  './voeu.js',
  './mobile.js',
  './fx.js',
  './edt.js',
  './tuto.html',
  './confidentialite.html',
  './logo-square.png',
  './ouroboros.webp',
  './manifest.json'
];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS))
  );
});

/* sons d'ambiance (focus.js) : gardes a part, jamais retelecharges a
   chaque version. Changer un son = changer ce nom. */
const CACHE_SONS = 'justdo-sons-1';

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.map(k => (k !== CACHE_NAME && k !== CACHE_SONS ? caches.delete(k) : null))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  /* les videos (pub) ne passent pas par le cache : trop lourdes */
  if (/\.mp4$/i.test(url.pathname)) return;
  if (/\/sons\/[a-z]+\.mp3$/.test(url.pathname)) {
    e.respondWith(caches.open(CACHE_SONS).then(c => c.match(req).then(hit => hit ||
      fetch(req).then(res => {
        if (res.status === 200) c.put(req, res.clone());
        return res;
      }))));
    return;
  }
  e.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then(res => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, copy));
        }
        return res;
      })
      /* certains hebergeurs redirigent /index.html vers / : le navigateur
         refuse une page redirigee gardee en cache, on la recopie */
      .catch(() => caches.match(req, { ignoreSearch: true }).then(hit => (hit && hit.redirected
        ? new Response(hit.body, { status: hit.status, headers: hit.headers }) : hit)))
  );
});

/* fin de sw.js */
/* ===== Rappels (notifications) : voir notif.js et la fonction
   serveur supabase/functions/push-rappels ===== */
function kvGet(key) {
  return new Promise(ok => {
    try {
      const r = indexedDB.open('justdo-sw', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('kv'); };
      r.onsuccess = () => {
        try {
          const g = r.result.transaction('kv').objectStore('kv').get(key);
          g.onsuccess = () => { ok(g.result || null); r.result.close(); };
          g.onerror = () => { ok(null); r.result.close(); };
        } catch (x) { ok(null); r.result.close(); }
      };
      r.onerror = () => ok(null);
    } catch (x) { ok(null); }
  });
}

try { importScripts('citations.js'); } catch (x) { /* la notification garde son texte simple */ }

/* Le titre des tâches ne part jamais sur le serveur : il est rangé ici par
   notif.js ({ lang, days: { 'AAAA-MM-JJ': [[minute ou null, titre, top]] } },
   seulement ce qui reste à faire). Renvoie le texte à afficher, ou null. */
function dayKey(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function agendaText(kind, a) {
  const now = new Date();
  const list = (a && a.days && a.days[dayKey(now)]) || [];
  if (!list.length) return null;
  const en = a.lang === 'en';
  const nm = now.getHours() * 60 + now.getMinutes();
  const hm = m => Math.floor(m / 60) + (en ? ':' : ' h ') + String(m % 60).padStart(2, '0');
  if (kind === 'task') {
    const near = list.filter(x => x[0] !== null && nm - x[0] >= -2 && nm - x[0] <= 25);
    if (!near.length) return null;
    near.sort((x, y) => y[0] - x[0]);
    const same = near.filter(x => x[0] === near[0][0]);
    return { title: same.map(x => x[1]).join(' + '), body: en ? 'Planned at ' + hm(near[0][0]) + '. Shall we?' : 'Prévu à ' + hm(near[0][0]) + '. On y va ?' };
  }
  /* la prochaine : l'essentiel d'abord, puis l'heure la plus proche, puis le reste */
  const order = x => (x[2] ? 0 : x[0] !== null && x[0] >= nm - 15 ? 1000 + x[0] : x[0] === null ? 3000 : 4000 + x[0]);
  const l = list.slice().sort((x, y) => order(x) - order(y));
  const first = l[0][1] + (l[0][0] !== null ? ' (' + hm(l[0][0]) + ')' : '');
  const n = l.length;
  if (kind === 'next') {
    return { title: (en ? 'Next: ' : 'La suite : ') + first,
      body: n === 1 ? (en ? 'It\'s the last one on your list.' : 'C\'est la dernière de ta liste.')
        : (en ? 'Then ' + (n - 1) + ' more today.' : 'Et encore ' + (n - 1) + ' après ça aujourd\'hui.') };
  }
  return { title: en ? 'The day is almost over' : 'La journée est bientôt finie',
    body: (en ? 'Still on your list: ' : 'Il te reste : ') + l.slice(0, 3).map(x => x[1]).join(', ') +
      (n > 3 ? (en ? ' and ' : ' et ') + (n - 3) + (en ? ' more.' : ' autres.') : '.') };
}
function quoteText(lang) {
  const C = self.JD_CITATIONS;
  if (!C || !C.length) return null;
  const n = new Date();
  const q = C[Math.floor(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / 864e5) % C.length];
  const en = lang === 'en';
  const txt = en ? q[1] : q[0];
  return q[2] ? { title: en ? q[3] : q[2], body: en ? '“' + txt + '”' : '« ' + txt + ' »' } : { title: 'Just do', body: txt };
}

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : '' }; }
  const pomo = d.kind === 'focus' || d.kind === 'brk';
  e.waitUntil((async () => {
    let body = d.body || '';
    let title = d.title || 'Just do';
    if (d.kind === 'task' || d.kind === 'next' || d.kind === 'soir' || d.kind === 'quote') {
      const a = await kvGet('agenda');
      const x = d.kind === 'quote' ? quoteText(a && a.lang) : agendaText(d.kind, a);
      if (x) { title = x.title; body = x.body; }
    }
    if (d.kind === 'voeu') {
      const v = await kvGet('voeu');                 /* l'objectif, gardé sur le téléphone */
      if (v && v.text) body = '« ' + v.text + ' »\n' + body;
    }
    let visible = false;
    if (pomo) {
      const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      visible = list.some(c => c.visibilityState === 'visible');
    }
    await self.registration.showNotification(title, {
      body: body,
      icon: 'logo-square.png',
      badge: 'logo-square.png',
      tag: d.tag || 'justdo',
      data: { url: d.url || './' },
      renotify: pomo || d.kind === 'task',
      requireInteraction: pomo && !visible,
      silent: visible,                               /* app ouverte : sa sonnerie joue déjà */
      vibrate: visible ? undefined : (pomo ? [300, 150, 300, 150, 600] : [120])
    });
    /* pastille sur l'icône : la journée n'est pas encore gagnée (l'app
       l'efface à la première action du jour) */
    if (!pomo && !/^(quote|task|next|soir|duo-join)$/.test(d.kind || '') && self.navigator && self.navigator.setAppBadge) {
      try { await self.navigator.setAppBadge(1); } catch (x) { /* non supporté */ }
    }
    if (visible) {                                   /* on ne double pas : on l'efface tout de suite */
      await new Promise(r => setTimeout(r, 2500));
      const ns = await self.registration.getNotifications({ tag: d.tag || 'justdo' });
      ns.forEach(n => n.close());
    }
  })());
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) {
      if (c.url.startsWith(self.registration.scope) && 'focus' in c) {
        if ('navigate' in c && c.url !== url) c.navigate(url).catch(() => {});
        return c.focus();
      }
    }
    return self.clients.openWindow(url);
  }));
});
