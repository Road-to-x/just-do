'use strict';

/* ==========================================================================
   Just do - Rappels (notifications Web Push)
   - Android / ordinateur : marche depuis le navigateur.
   - iPhone (iOS 16.4+) : seulement si Just do est ajoute a l'ecran
     d'accueil ; sinon on montre comment faire.
   Chaque type de rappel a son interrupteur (KINDS). Le telephone donne au
   serveur (table push_subs) juste ce qu'il faut pour decider d'un rappel :
   fuseau, langue, dernier jour actif, serie, choix, HEURES des prochaines
   taches et nombre de choses restantes. Jamais un titre de tache ni le texte
   de l'objectif : ils restent ici (IndexedDB « justdo-sw ») et sw.js les
   ajoute lui-meme. Serveur : supabase/v1.12-rappels-semaine-duo.sql et la
   fonction push-rappels.
   ========================================================================== */
(function () {
  const VAPID = 'BE215cRb0NZS145p-QL2D6YBFbDScLOd-q1BRnwcBm_NCr0VNskkMQ5vKigow9zb2MMB-XTR_X6FonsLuzEbL74';
  const K = 'justdo-notif';  /* { on, endpoint, lastPing, want, hours, wantSent, agSent } */
  /* type, heure reglable (cle serveur, choix, defaut) */
  const KINDS = [
    ['task'],
    ['next', 'h_next', [12, 13, 14, 15, 16, 17, 18, 19], 17],
    ['soir', 'h_soir', [18, 19, 20, 21, 22], 20],
    ['serie'],
    ['voeu', 'h_voeu', [6, 7, 8, 9, 10, 12, 14, 17, 18, 19, 20, 21], 8],
    ['quote', 'h_quote', [7, 9, 11, 12, 13, 14, 15, 16], 13],
    ['duo'],
    ['timer'],
    ['bilan']
  ];

  const TX = {
    fr: {
      title: 'Rappels',
      desc: 'Tes tâches à l\'heure, ce qu\'il te reste à faire, ta série, un peu de motivation. Même app fermée, et tu gardes seulement ce que tu veux.',
      descOn: 'Garde ce qui t\'aide, coupe le reste.',
      on: 'Activés', off: 'Activer', turnOff: 'Tout désactiver', at: 'Heure : ',
      k: {
        task: ['Tâches à l\'heure', 'Un rappel au moment prévu dans Planifier.'],
        next: ['Prochaine chose à faire', 'La suite de ta liste, s\'il reste quelque chose.'],
        soir: ['Fin de journée', 'Ce qu\'il te reste avant d\'aller dormir.'],
        serie: ['Série en danger', 'Le soir, seulement si tu n\'as rien fait. Même heure que la fin de journée.'],
        voeu: ['Ton objectif', 'Pourquoi tu fais tout ça, avec tes mots.'],
        quote: ['Motivation', 'Une citation ou une phrase par jour.'],
        duo: ['Duo', 'Quand l\'autre a fini sa journée ou te fait signe.'],
        timer: ['Minuteur Pomodoro', 'La fin du focus et de la pause.'],
        bilan: ['Bilan du dimanche', 'Ta semaine en résumé, à 19 h.']
      },
      denied: 'Les notifications sont bloquées pour Just do. Autorise-les dans les réglages du navigateur, puis réessaie.',
      unsupported: 'Ce navigateur ne gère pas les notifications.',
      insecure: 'Les rappels ne marchent que sur une adresse sécurisée (https), comme la version en ligne de Just do. Sur une adresse de test (http://192.168…), ils ne peuvent pas s\'activer.',
      brave: 'Dans Brave, ouvre brave://settings/privacy, active « Utiliser les services Google pour la messagerie push », relance Brave puis réessaie.',
      iosT: 'Sur iPhone : ajoute d\'abord Just do à ton écran d\'accueil',
      iosS: 'Dans Safari : bouton Partager, puis « Sur l\'écran d\'accueil ». Ouvre ensuite Just do depuis l\'icône et reviens ici.',
      fail: 'Impossible d\'activer les rappels pour l\'instant. Vérifie ta connexion et réessaie.',
      done: 'Rappels activés. À ce soir.',
      test: 'Envoyer un test', testT: 'Just do', testB: 'Les rappels marchent. Ta série est entre de bonnes mains.'
    },
    en: {
      title: 'Reminders',
      desc: 'Your tasks on time, what is left to do, your streak, a bit of motivation. Even with the app closed, and you keep only what you want.',
      descOn: 'Keep what helps you, turn off the rest.',
      on: 'On', off: 'Turn on', turnOff: 'Turn everything off', at: 'Time: ',
      k: {
        task: ['Tasks on time', 'A reminder at the time set in Plan.'],
        next: ['Next thing to do', 'What comes next on your list, if anything is left.'],
        soir: ['End of the day', 'What is left before you go to sleep.'],
        serie: ['Streak in danger', 'In the evening, only if you did nothing. Same time as the end of the day.'],
        voeu: ['Your goal', 'Why you do all this, in your own words.'],
        quote: ['Motivation', 'One quote or line a day.'],
        duo: ['Duo', 'When your partner finishes their day or nudges you.'],
        timer: ['Pomodoro timer', 'The end of the focus and of the break.'],
        bilan: ['Sunday recap', 'Your week in short, at 7 pm.']
      },
      denied: 'Notifications are blocked for Just do. Allow them in your browser settings, then try again.',
      unsupported: 'This browser does not support notifications.',
      insecure: 'Reminders only work on a secure address (https), like the online version of Just do. On a test address (http://192.168…), they cannot be turned on.',
      brave: 'In Brave, open brave://settings/privacy, turn on "Use Google services for push messaging", restart Brave and try again.',
      iosT: 'On iPhone: first add Just do to your Home Screen',
      iosS: 'In Safari: Share button, then "Add to Home Screen". Then open Just do from the icon and come back here.',
      fail: 'Could not turn on reminders right now. Check your connection and try again.',
      done: 'Reminders on. See you tonight.',
      test: 'Send a test', testT: 'Just do', testB: 'Reminders work. Your streak is in good hands.'
    }
  };
  const lg = () => (localStorage.getItem('justdo-lang') === 'en' ? 'en' : 'fr');
  const T = () => TX[lg()];
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);
  const read = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch (e) { return {}; } };
  const write = (v) => { try { localStorage.setItem(K, JSON.stringify(v)); } catch (e) { /* plein */ } };
  const p2 = (n) => String(n).padStart(2, '0');
  const dk = (d) => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());

  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) ||
    navigator.standalone === true;
  const isAndroid = () => /android/i.test(navigator.userAgent);
  const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  /* pourquoi ca ne peut pas marcher ici (null = ca peut marcher) */
  function blocker() {
    if (isIOS() && !standalone()) return 'ios';
    if (!window.isSecureContext) return 'insecure';
    if (supported()) return null;
    if (navigator.brave) return isAndroid() ? 'braveAndroid' : 'brave';
    return 'unsupported';
  }

  function b64ToBytes(s) {
    const pad = '='.repeat((4 - s.length % 4) % 4);
    const b = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
    const out = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
    return out;
  }

  /* ---------- Serveur ---------- */
  function rpc(fn, body) {
    const a = window.JustDoAuth;
    if (!a) return Promise.reject(new Error('noauth'));
    const url = a.url + '/rest/v1/rpc/' + fn;
    const opts = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
    if (a.user()) return a.fetch(url, opts);
    opts.headers.apikey = a.key;
    return fetch(url, opts);
  }
  function snapshot() {
    let r = null;
    try { r = window.JustDoSerie && window.JustDoSerie.get(); } catch (e) { r = null; }
    let tz = 'UTC';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) { /* ignore */ }
    return {
      p_tz: tz, p_lang: lg(),
      p_last_active: r && r.todayOn ? dk(new Date()) : null,
      p_streak: r ? r.count : 0
    };
  }
  function save(sub, hour) {
    const j = sub.toJSON();
    return rpc('push_save', Object.assign({
      p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth,
      p_hour: hour
    }, snapshot())).then((r) => { if (!r.ok) throw new Error('srv ' + r.status); });
  }
  /* apres chaque action (et au lancement) : le serveur sait si la journee
     est deja validee, donc pas de rappel inutile */
  let pingT = 0, prefT = 0, oldSrv = false;   /* oldSrv : SQL v1.12 pas encore lance */
  function ping() {
    const s = read();
    if (!s.on || !s.endpoint) return;
    mirrorVoeu();
    sendPrefs();
    agendaSoon();
    clearTimeout(pingT);
    pingT = setTimeout(() => {
      const snap = snapshot();
      const sig = JSON.stringify(snap);
      if (sig === s.lastPing) return;
      rpc('push_ping', Object.assign({ p_endpoint: s.endpoint }, snap)).then((r) => {
        if (r.ok) { const c = read(); c.lastPing = sig; write(c); }
      }).catch(() => { /* hors ligne : on reessaiera */ });
    }, 1500);
  }


  /* ---------- Les choix : un interrupteur par type, tout allume au depart ---------- */
  function hourOf(s, kd) {
    if (kd[1] === 'h_soir') return s.hour || 20;                   /* cle d'avant la v1.12 */
    if (kd[1] === 'h_voeu' && s.goal > 0) return s.goal;
    return (s.hours && s.hours[kd[1]]) || kd[3];
  }
  function wantOf(s) {
    const w = s.want || {};
    const out = {};
    KINDS.forEach((kd) => {
      out[kd[0]] = w[kd[0]] !== undefined ? !!w[kd[0]]
        : !(kd[0] === 'voeu' && s.goal === null);                  /* deja coupe avant la v1.12 */
      if (kd[1]) out[kd[1]] = hourOf(s, kd);
    });
    return out;
  }
  const srvReady = () => !!(window.JustDoDuo && window.JustDoDuo.ready());
  /* avant la v1.12 du serveur, l'heure du soir passe par push_save */
  function oldHour(h) {
    registration().then((reg) => reg.pushManager.getSubscription())
      .then((sub) => sub && save(sub, h)).catch(() => { /* hors ligne */ });
  }
  function sendPrefs() {
    const s = read();
    if (!s.on || !s.endpoint) return;
    const w = wantOf(s);
    const u = window.JustDoAuth && window.JustDoAuth.user();
    const sig = JSON.stringify(w) + (u ? u.id : '');               /* le compte relie le duo */
    if (oldSrv || sig === s.wantSent) return;
    rpc('push_prefs', { p_endpoint: s.endpoint, p_want: w }).then((r) => {
      if (r.ok) { const c = read(); c.wantSent = sig; write(c); return null; }
      /* serveur pas encore a jour : l'ancien reglage de l'objectif suffit */
      oldSrv = r.status === 404;
      return oldSrv ? rpc('push_goal', { p_endpoint: s.endpoint, p_hour: w.voeu ? w.h_voeu : null }) : null;
    }).catch(() => { /* hors ligne : au prochain lancement */ });
  }

  /* ---------- Taches : les heures au serveur, les titres au telephone ---------- */
  let agT = 0;
  function agendaSoon() { clearTimeout(agT); agT = setTimeout(sendAgenda, 1800); }
  function sendAgenda() {
    const s = read();
    if (oldSrv || !s.on || !s.endpoint || !window.JustDoPlan || !window.JustDoPlan.reminders) return;
    const days = window.JustDoPlan.reminders(3);
    put('agenda', { lang: lg(), days: days });
    const at = [], left = {}, now = Date.now();
    Object.keys(days).forEach((k) => {
      left[k] = days[k].length;
      const p = k.split('-');
      days[k].forEach((x) => {
        if (x[0] === null) return;
        const t = new Date(+p[0], p[1] - 1, +p[2], 0, x[0]).getTime();
        if (t > now && at.indexOf(t) < 0) at.push(t);
      });
    });
    at.sort((a, b) => a - b);
    /* une heure passee ne change rien pour le serveur : on n'envoie que si
       le reste bouge */
    const sig = JSON.stringify([left, at]);
    const old = s.agSent || '';
    if (sig === old) return;
    try {
      const o = JSON.parse(old);
      if (JSON.stringify(o[0]) === JSON.stringify(left) &&
          JSON.stringify(o[1].filter((t) => t > now)) === JSON.stringify(at)) return;
    } catch (e) { /* premier envoi */ }
    rpc('push_agenda', { p_endpoint: s.endpoint, p_at: at.slice(0, 60).map((t) => new Date(t).toISOString()), p_left: left })
      .then((r) => { if (r.ok) { const c = read(); c.agSent = sig; write(c); } })
      .catch(() => { /* hors ligne */ });
  }
  /* Le texte de l'objectif ne part jamais sur le serveur : on le range ici
     pour que le service worker l'ajoute lui-meme a la notification. */
  function mirrorVoeu() {
    let v = null;
    try { v = JSON.parse(localStorage.getItem('justdo-voeu')); } catch (e) { v = null; }
    const text = v && typeof v.text === 'string' ? v.text.slice(0, 160) : '';
    put('voeu', { text: text, lang: lg() });
  }
  /* rangement lu par sw.js */
  function put(key, val) {
    if (!window.indexedDB) return;
    const r = indexedDB.open('justdo-sw', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('kv'); };
    r.onsuccess = () => {
      try {
        const tx = r.result.transaction('kv', 'readwrite');
        tx.objectStore('kv').put(val, key);
        tx.oncomplete = () => r.result.close();
      } catch (e) { r.result.close(); }
    };
  }
  /* minuteur Pomodoro : fin prevue (ms) ou null quand il s'arrete */
  function timer(endMs, kind) {
    const s = read();
    if (!s.on || !s.endpoint) return;
    rpc('push_timer', {
      p_endpoint: s.endpoint,
      p_end: endMs ? new Date(endMs).toISOString() : null,
      p_kind: kind === 'focus' ? 'focus' : 'brk'
    }).catch(() => { /* hors ligne */ });
  }

  function registration() {
    return navigator.serviceWorker.getRegistration().then((reg) => reg || navigator.serviceWorker.register('sw.js'))
      .then(() => navigator.serviceWorker.ready);
  }

  function enable(hour) {
    const L = T();
    const why = blocker();
    if (why) return Promise.reject(new Error(why));
    return Notification.requestPermission().then((p) => {
      if (p !== 'granted') throw new Error('denied');
      return registration();
    }).then((reg) => reg.pushManager.getSubscription().then((old) => old ||
      reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID) })))
      .then((sub) => save(sub, hour).then(() => {
        const o = read();
        write({ on: true, hour: hour, endpoint: sub.endpoint, lastPing: '', want: o.want, hours: o.hours, goal: o.goal });
        sendPrefs();
        mirrorVoeu();
        sendAgenda();
        if (window.jdTrack) window.jdTrack('rappels-actives', true);
        return L.done;
      }));
  }

  function disable() {
    const s = read();
    write({ on: false, hour: s.hour || 20, want: s.want, hours: s.hours, goal: s.goal });
    put('agenda', null);
    const done = s.endpoint ? rpc('push_delete', { p_endpoint: s.endpoint }).catch(() => {}) : Promise.resolve();
    return done.then(() => (supported() ? registration().then((reg) => reg.pushManager.getSubscription())
      .then((sub) => (sub ? sub.unsubscribe() : null)).catch(() => null) : null));
  }

  function test() {
    const L = T();
    return registration().then((reg) => reg.showNotification(L.testT, {
      body: L.testB, icon: 'logo-square.png', badge: 'logo-square.png', tag: 'justdo-test'
    }));
  }

  /* ---------- Carte des parametres ---------- */
  function cardHTML() {
    const L = T();
    const s = read();
    const iosBlock = isIOS() && !standalone();
    const insecure = !window.isSecureContext && !iosBlock;
    const w = wantOf(s);
    const D = window.JustDoDuo, duo = !!(D && D.live());
    /* serveur pas encore a jour : seulement ce qui marche deja */
    const all = srvReady();
    const kinds = all ? KINDS.filter((kd) => kd[0] !== 'duo' || duo)
      : KINDS.filter((kd) => kd[0] === 'serie' || kd[0] === 'voeu').map((kd) => kd[0] === 'serie' ? ['serie'].concat(KINDS[2].slice(1)) : kd);
    const rows = kinds.map((kd) => {
      const k = kd[0], tx = L.k[k], on = w[k];
      return '<div class="nt-k' + (on ? '' : ' off') + '" data-k="' + k + '"><div class="nt-kt"><b id="nt-l-' + k + '">' +
        esc(tx[0]) + '</b><small>' + esc(tx[1]) + '</small></div>' +
        (kd[1] ? '<select data-h="' + kd[1] + '" aria-label="' + esc(L.at + tx[0]) + '"' + (on ? '' : ' disabled') + '>' + kd[2].map((h) =>
          '<option value="' + h + '"' + (h === w[kd[1]] ? ' selected' : '') + '>' + h + ' h</option>').join('') + '</select>' : '') +
        (all || k !== 'serie' ? '<button type="button" class="nt-sw" role="switch" aria-checked="' + on + '" aria-labelledby="nt-l-' + k + '"></button>' : '') + '</div>';
    }).join('');
    return '<div class="st-card nt-card"><div class="st-perf-row"><div>' +
      '<div class="st-title">' + esc(L.title) + '</div>' +
      '<p class="st-desc">' + esc(s.on ? L.descOn : L.desc) + '</p></div>' +
      (iosBlock || insecure ? '' : '<button type="button" id="nt-btn" class="' +
        (s.on ? 'st-toggle-btn is-on' : 'primary nt-go') + '">' + esc(s.on ? L.on : L.off) + '</button>') + '</div>' +
      (iosBlock ? '<div class="nt-ios"><b>' + esc(L.iosT) + '</b><p>' + esc(L.iosS) + '</p></div>' : '') +
      (insecure ? '<div class="nt-ios"><p>' + esc(GX[lg()].insecure.intro) + '</p></div>' : '') +
      (s.on ? '<div class="nt-ks">' + rows + '</div><div class="nt-row">' +
        '<button type="button" class="ghost" id="nt-test">' + esc(L.test) + '</button>' +
        '<button type="button" class="ghost" id="nt-off">' + esc(L.turnOff) + '</button></div>' : '') +
      '<p class="nt-msg" hidden></p></div>';
  }
  function bind(box, again) {
    const L = T();
    const msg = box.querySelector('.nt-msg');
    const say = (t) => { if (msg) { msg.textContent = t; msg.hidden = !t; } };
    const btn = box.querySelector('#nt-btn');
    if (btn) {
      btn.onclick = () => {
        if (read().on) return;
        btn.disabled = true;
        turnOn((t) => {
          if (read().on) {
            again();
            setTimeout(() => {
              const m = document.querySelector('#settings-view .nt-msg'); if (m) { m.textContent = t; m.hidden = false; }
            }, 0);
          } else { btn.disabled = false; say(t); }
        }).then((ok) => { if (!ok) btn.disabled = false; });
      };
    }
    const change = (fn) => {
      const s = read();
      fn(s);
      write(s);
      clearTimeout(prefT);
      prefT = setTimeout(sendPrefs, 700);        /* plusieurs reglages d'affilee = un envoi */
    };
    box.querySelectorAll('.nt-sw').forEach((b) => {
      b.onclick = () => {
        const row = b.closest('.nt-k');
        const on = b.getAttribute('aria-checked') !== 'true';
        b.setAttribute('aria-checked', String(on));
        row.classList.toggle('off', !on);
        const h = row.querySelector('select');
        if (h) h.disabled = !on;
        change((s) => { s.want = Object.assign({}, s.want); s.want[row.dataset.k] = on; });
      };
    });
    box.querySelectorAll('.nt-k select').forEach((x) => {
      x.onchange = () => change((s) => {
        const k = x.dataset.h;
        if (k === 'h_soir') { s.hour = +x.value; if (!srvReady()) oldHour(s.hour); }
        else if (k === 'h_voeu') s.goal = +x.value;
        else { s.hours = Object.assign({}, s.hours); s.hours[k] = +x.value; }
      });
    });
    const tb = box.querySelector('#nt-test');
    if (tb) tb.onclick = () => { test().catch(() => say(L.fail)); };
    const off = box.querySelector('#nt-off');
    if (off) off.onclick = () => { disable().then(again, again); };
  }

  document.addEventListener('justdo:entry', ping);
  document.addEventListener('justdo:action', ping);
  document.addEventListener('justdo:plan', agendaSoon);
  window.addEventListener('load', () => setTimeout(ping, 5000));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) ping(); });

  /* ---------- Le rappel « Active les rappels » + guide pas a pas ----------
     Une carte sur l'accueil (la moins prioritaire), une fois que
     l'utilisateur a commence (serie de 2 jours ou plus). « Plus tard » la
     cache 7 jours. Le bouton fait le plus simple possible :
     - si tout est pret : un seul toucher, le navigateur demande la permission ;
     - sinon : un guide adapte a SON navigateur, etape par etape. */
  const K_LATER = 'justdo-notif-later';
  const GX = {
    fr: {
      cardT: 'Active les rappels', cardS: 'Tes tâches à l\'heure, ce qu\'il te reste le soir, et un peu de motivation. Tu gardes seulement ce que tu veux.',
      go: 'Activer', later: 'Plus tard', ok: 'OK', retry: 'C\'est fait, réessayer',
      gT: 'Activer les rappels',
      ios: { intro: 'Sur iPhone, les rappels marchent seulement quand Just do est installé sur ton écran d\'accueil.',
        steps: ['En bas de Safari, touche le bouton Partager (le carré avec une flèche).',
          'Choisis « Sur l\'écran d\'accueil », puis « Ajouter ».',
          'Ouvre Just do avec la nouvelle icône et touche à nouveau « Activer ».'] },
      brave: { intro: 'Brave bloque les rappels par défaut. Un réglage suffit :',
        steps: ['Touche « Copier l\'adresse » ci-dessous, puis colle-la dans la barre d\'adresse de Brave.',
          'Active « Utiliser les services Google pour la messagerie push ».',
          'Relance Brave, reviens ici et touche « Réessayer ».'] },
      braveAndroid: { intro: 'Brave sur Android ne peut pas envoyer de rappels. Utilise Chrome pour ça :',
        steps: ['Ouvre road-to-x.github.io/just-do dans Chrome.',
          'Menu ⋮ en haut à droite, puis « Installer l\'application ».',
          'Ouvre Just do depuis l\'icône et touche « Activer ».'] },
      denied: { intro: 'Tu as refusé les rappels pour Just do. Pour les autoriser :',
        android: ['Touche le cadenas à gauche de l\'adresse.', 'Touche « Autorisations », puis « Notifications ».',
          'Choisis « Autoriser », puis touche « Réessayer ».'],
        ios: ['Ouvre l\'app Réglages de l\'iPhone.', 'Touche « Notifications », puis « Just do ».',
          'Active « Autoriser les notifications ».'],
        desk: ['Clique sur le cadenas à gauche de l\'adresse.', 'À « Notifications », choisis « Autoriser ».',
          'Clique sur « Réessayer ».'] },
      insecure: { intro: 'Tu es sur une adresse de test (http). Les navigateurs n\'y autorisent pas les rappels : ils marcheront sur la vraie adresse de Just do (https).', steps: [] },
      unsupported: { intro: 'Ce navigateur ne gère pas les rappels. Ouvre Just do dans Chrome (Android, ordinateur) ou dans Safari (iPhone).', steps: [] },
      broken: { intro: 'Le service de rappels de ton navigateur n\'a pas répondu. Vérifie ta connexion et réessaie dans un moment.', steps: [] },
      copy: 'Copier l\'adresse', copied: 'Adresse copiée'
    },
    en: {
      cardT: 'Turn on reminders', cardS: 'Your tasks on time, what is left in the evening, and a bit of motivation. You keep only what you want.',
      go: 'Turn on', later: 'Later', ok: 'OK', retry: 'Done, try again',
      gT: 'Turn on reminders',
      ios: { intro: 'On iPhone, reminders only work when Just do is installed on your Home Screen.',
        steps: ['At the bottom of Safari, tap the Share button (the square with an arrow).',
          'Choose "Add to Home Screen", then "Add".',
          'Open Just do with the new icon and tap "Turn on" again.'] },
      brave: { intro: 'Brave blocks reminders by default. One setting is enough:',
        steps: ['Tap "Copy the address" below, then paste it in Brave\'s address bar.',
          'Turn on "Use Google services for push messaging".',
          'Restart Brave, come back here and tap "Try again".'] },
      braveAndroid: { intro: 'Brave on Android cannot send reminders. Use Chrome for that:',
        steps: ['Open road-to-x.github.io/just-do in Chrome.',
          'Menu ⋮ at the top right, then "Install app".',
          'Open Just do from the icon and tap "Turn on".'] },
      denied: { intro: 'You blocked reminders for Just do. To allow them:',
        android: ['Tap the lock left of the address.', 'Tap "Permissions", then "Notifications".',
          'Choose "Allow", then tap "Try again".'],
        ios: ['Open the iPhone Settings app.', 'Tap "Notifications", then "Just do".',
          'Turn on "Allow Notifications".'],
        desk: ['Click the lock left of the address.', 'Next to "Notifications", choose "Allow".',
          'Click "Try again".'] },
      insecure: { intro: 'You are on a test address (http). Browsers do not allow reminders there: they will work on the real Just do address (https).', steps: [] },
      unsupported: { intro: 'This browser does not support reminders. Open Just do in Chrome (Android, computer) or Safari (iPhone).', steps: [] },
      broken: { intro: 'Your browser\'s reminder service did not answer. Check your connection and try again in a moment.', steps: [] },
      copy: 'Copy the address', copied: 'Address copied'
    }
  };
  const G = () => GX[lg()];

  /* l'etat a resoudre en premier (null = un toucher suffit) */
  function need() {
    const b = blocker();
    if (b) return b;
    if (Notification.permission === 'denied') return 'denied';
    return null;
  }
  function guideOf(r) {
    const g = G();
    if (r === 'denied') {
      const d = g.denied;
      return { intro: d.intro, steps: isIOS() ? d.ios : isAndroid() ? d.android : d.desk };
    }
    return g[r] || g.broken;
  }

  function guide(r, after) {
    const g = G();
    let dlg = document.getElementById('nt-dlg');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'nt-dlg';
      document.body.appendChild(dlg);
      dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    }
    const gd = guideOf(r);
    const steps = gd.steps || [];
    const canRetry = r === 'brave' || r === 'denied' || r === 'broken';
    dlg.innerHTML = '<div class="dlg-in nt-guide"><div class="dlg-head"><h3>' + esc(g.gT) + '</h3></div>' +
      '<p class="nt-intro">' + esc(gd.intro) + '</p>' +
      (steps.length ? '<ol class="nt-steps">' + steps.map((x, i) => '<li><span>' + (i + 1) + '</span><p>' + esc(x) +
        '</p></li>').join('') + '</ol>' : '') + (r === 'brave' ? '<button type="button" class="ghost nt-copy" data-copy>' + esc(g.copy) + '</button>' : '') +
      '<p class="nt-msg" hidden></p><div class="dlg-actions"><span class="sp"></span>' +
      (canRetry ? '<button type="button" class="primary" data-retry>' + esc(g.retry) + '</button>'
        : '<button type="button" class="primary" data-x>' + esc(g.ok) + '</button>') + '</div></div>';
    const cp = dlg.querySelector('[data-copy]');
    if (cp) {
      cp.onclick = () => {
        const done = () => { cp.textContent = g.copied; };
        if (navigator.clipboard) navigator.clipboard.writeText('brave://settings/privacy').then(done, done);
      };
    }
    const x = dlg.querySelector('[data-x]');
    if (x) x.onclick = () => dlg.close();
    const re = dlg.querySelector('[data-retry]');
    if (re) {
      re.onclick = () => {
        dlg.close();
        turnOn(after);
      };
    }
    dlg.showModal();
  }

  /* LE bouton « Activer », partout : un toucher, ou le guide */
  function turnOn(after) {
    const r = need();
    if (r) { guide(r, after); return Promise.resolve(false); }
    return enable(read().hour || 20).then((t) => {
      if (after) after(t);
      return true;
    }).catch((e) => {
      let c = e && e.message;
      /* l'abonnement a echoue : dans Brave, c'est le reglage push */
      if (['denied', 'brave', 'braveAndroid', 'ios', 'unsupported', 'insecure'].indexOf(c) < 0) {
        c = navigator.brave ? (isAndroid() ? 'braveAndroid' : 'brave') : 'broken';
      }
      guide(c, after);
      return false;
    });
  }

  /* la carte de l'accueil : seulement si elle peut servir */
  function shouldPrompt() {
    if (read().on) return false;
    if (!window.isSecureContext && !(isIOS() && !standalone())) return false;
    if (Date.now() - (parseInt(localStorage.getItem(K_LATER), 10) || 0) < 7 * 86400000) return false;
    let r = null;
    try { r = window.JustDoSerie && window.JustDoSerie.get(); } catch (e) { r = null; }
    return !!r && r.count >= 2;
  }
  function homeCardHTML() {
    if (!shouldPrompt()) return '';
    const g = G();
    return '<div class="hm-cd nt-cd"><div class="hm-cd-h"><span class="hm-cd-i">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/></svg>' +
      '</span><b>' + esc(g.cardT) + '</b></div><p>' + esc(g.cardS) + '</p><div class="hm-cd-acts">' +
      '<button type="button" class="hm-cd-b" data-notif="on">' + esc(g.go) + '</button>' +
      '<button type="button" class="hm-cd-b alt" data-notif="later">' + esc(g.later) + '</button></div></div>';
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-notif]');
    if (!b) return;
    const card = b.closest('.nt-cd');
    if (b.getAttribute('data-notif') === 'later') {
      try { localStorage.setItem(K_LATER, String(Date.now())); } catch (x) { /* ignore */ }
      if (card) card.remove();
      return;
    }
    turnOn((msg) => {
      if (card && read().on) {
        card.innerHTML = '<div class="hm-cd-h"><b>' + esc(msg) + '</b></div>';
        setTimeout(() => card.remove(), 3000);
      }
    });
  });

  window.JustDoNotif = {
    cardHTML: cardHTML, bind: bind, on: () => !!read().on, timer: timer,
    homeCardHTML: homeCardHTML, turnOn: turnOn, guide: guide
  };
})();
