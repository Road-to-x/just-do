'use strict';

/* ==========================================================================
   Just do - Evenement duo
   Deux personnes qui se connaissent (code ou lien, jamais au hasard).
   - Les deux agissent le meme jour : +boost % sur les points de ce jour.
   - L'un rate un jour : ce jour est rate pour les deux (un joker, ou la serie).
   Le serveur decide de tout (supabase/v1.12-rappels-semaine-duo.sql) ; ici on
   garde seulement sa derniere reponse dans « justdo-duo », lue par serie.js
   (miss) et rangs.js (both). Hors evenement, ou si le serveur ne connait pas
   encore le duo, rien ne s'affiche.
   Requetes : 1 par jour hors duo ; en duo, au retour dans l'app et a la
   premiere action du jour.
   ========================================================================== */
(function () {
  const K = 'justdo-duo';          /* { uid, day, at, event, duo, code, ended, both, miss } */
  const K_IN = 'justdo-duo-in';    /* code recu par lien, pas encore accepte */
  const K_NO = 'justdo-duo-non';   /* invitation de l'accueil refusee (debut de l'evenement) */

  const TX = {
    fr: {
      title: 'Duo', until: 'Jusqu\'au {d}', you: 'Toi', done: 'fait', wait: 'pas encore',
      with: 'Duo avec {p}',
      sBoth: 'C\'est fait pour vous deux : +{n} % sur vos points du jour.',
      sMe: 'Il manque {p} pour avoir le bonus.',
      sThem: '{p} a fini. Une action et vous avez le bonus.',
      sNone: 'Une action chacun avant minuit : +{n} % pour vous deux.',
      late: 'Hier manque pour {p}. Si c\'était fait sans connexion, il faut ouvrir l\'app aujourd\'hui. Sinon, le jour est raté pour vous deux.',
      lateMe: 'Hier manque pour toi. Si tu avais agi, note-le aujourd\'hui. Sinon, le jour est raté pour vous deux.',
      nudge: 'Faire signe', nudged: 'Signe envoyé', see: 'Voir le duo',
      pT: 'Événement duo', pS: 'Jusqu\'au {d} : +{n} % de points les jours où vous agissez tous les deux. Mais si l\'un rate, c\'est raté pour les deux.',
      pGo: 'Former un duo', pNo: 'Non merci',
      inT: 'On t\'invite en duo', inS: 'Regarde qui c\'est, et ce que vous risquez.', inGo: 'Voir l\'invitation', inNo: 'Ignorer',
      tag: 'À deux, on lâche moins.',
      g1: '+{n} % de points', g1s: 'Les jours où vous avez agi tous les deux. Ça compte aussi dans le classement.',
      g2: 'Risque doublé', g2s: 'Si l\'un rate un jour, il est raté pour les deux : un joker chacun. Plus de joker, la série tombe.',
      g3: 'Libre', g3s: 'Tu quittes quand tu veux. Après 2 jours ratés d\'affilée, le duo s\'arrête tout seul.',
      g4: 'Ce que l\'autre voit', g4s: 'Ton pseudo, et si ta journée est faite. Rien d\'autre.',
      inv: 'Inviter quelqu\'un', invS: 'Tu reçois un code à lui envoyer. Il marche 48 h.',
      code: 'Ton code', share: 'Envoyer', copy: 'Copier le lien', copied: 'Lien copié',
      codeS: 'Le duo démarre dès que la personne accepte.',
      have: 'J\'ai un code', ph: 'Ex : K7PQ2M', ok: 'Valider',
      msg: 'Fais équipe avec moi sur Just do : +{n} % de points les jours où on agit tous les deux. Mon code : {c}',
      needAcc: 'Il faut un compte : c\'est lui qui relie vos deux téléphones.', acc: 'Créer un compte ou me connecter',
      needPseudo: 'Ajoute d\'abord un pseudo dans ton compte : c\'est le nom que l\'autre verra.', accP: 'Ajouter mon pseudo',
      cfT: 'Faire équipe avec {p} ?', cfS: 'Ta série : {n} {d}, {j}.', day: 'jour', days: 'jours',
      j0: 'aucun joker', j1: '1 joker', j2: '{n} jokers',
      cfGo: 'C\'est parti', cfNo: 'Pas maintenant',
      tIn: 'Duo avec {p} : c\'est parti.', tBoth: 'Duo validé : +{n} % pour {p} et toi.',
      tMiss: 'Un jour manque pour {p} : il est raté pour vous deux.', tEnd: 'Ton duo avec {p} est terminé.',
      ended: 'Ton duo avec {p} est terminé. Tes points et ta série restent.',
      strip: 'Ces 14 derniers jours', lB: 'à deux', lM: 'raté', lO: 'un seul', sum: '{n} {d} à deux',
      leave: 'Quitter le duo', lvT: 'Quitter le duo avec {p} ?',
      lvS: 'Tes points et ta série restent. Vos jours déjà passés comptent toujours.', lvGo: 'Quitter', cancel: 'Annuler',
      e: { bad_code: 'Ce code ne marche pas, ou il a plus de 48 h. Demandes-en un nouveau.', self: 'C\'est ton propre code.',
        taken: 'Cette personne est déjà en duo.', in_duo: 'Tu es déjà en duo.', no_event: 'L\'événement est terminé.',
        no_pseudo: 'Ajoute d\'abord un pseudo dans ton compte.', net: 'Pas de réponse. Vérifie ta connexion et réessaie.',
        expired: 'Ta session a expiré : reconnecte-toi.' }
    },
    en: {
      title: 'Duo', until: 'Until {d}', you: 'You', done: 'done', wait: 'not yet',
      with: 'Duo with {p}',
      sBoth: 'Done for both of you: +{n}% on today\'s points.',
      sMe: '{p} is missing for the bonus.',
      sThem: '{p} is done. One action and you get the bonus.',
      sNone: 'One action each before midnight: +{n}% for both.',
      late: 'Yesterday is missing for {p}. If it was done offline, the app must be opened today. Otherwise the day is missed for both of you.',
      lateMe: 'Yesterday is missing for you. If you did something, log it today. Otherwise the day is missed for both of you.',
      nudge: 'Nudge', nudged: 'Nudge sent', see: 'See the duo',
      pT: 'Duo event', pS: 'Until {d}: +{n}% points on days when you both take action. But if one misses, it\'s missed for both.',
      pGo: 'Form a duo', pNo: 'No thanks',
      inT: 'You\'re invited to a duo', inS: 'See who it is, and what you both risk.', inGo: 'See the invitation', inNo: 'Ignore',
      tag: 'Harder to quit when you\'re two.',
      g1: '+{n}% points', g1s: 'On days when you both took action. It counts on the leaderboard too.',
      g2: 'Double risk', g2s: 'If one misses a day, it\'s missed for both: one joker each. No joker left, the streak falls.',
      g3: 'Free', g3s: 'Leave whenever you want. After 2 missed days in a row, the duo stops by itself.',
      g4: 'What they see', g4s: 'Your username, and whether your day is done. Nothing else.',
      inv: 'Invite someone', invS: 'You get a code to send them. It works for 48 h.',
      code: 'Your code', share: 'Send', copy: 'Copy the link', copied: 'Link copied',
      codeS: 'The duo starts as soon as they accept.',
      have: 'I have a code', ph: 'E.g. K7PQ2M', ok: 'Confirm',
      msg: 'Team up with me on Just do: +{n}% points on days when we both take action. My code: {c}',
      needAcc: 'You need an account: it links your two phones.', acc: 'Create an account or log in',
      needPseudo: 'Add a username to your account first: it is the name they will see.', accP: 'Add my username',
      cfT: 'Team up with {p}?', cfS: 'Your streak: {n} {d}, {j}.', day: 'day', days: 'days',
      j0: 'no joker', j1: '1 joker', j2: '{n} jokers',
      cfGo: 'Let\'s go', cfNo: 'Not now',
      tIn: 'Duo with {p}: let\'s go.', tBoth: 'Duo done: +{n}% for you and {p}.',
      tMiss: 'A day is missing for {p}: it is missed for both of you.', tEnd: 'Your duo with {p} is over.',
      ended: 'Your duo with {p} is over. You keep your points and your streak.',
      strip: 'Last 14 days', lB: 'together', lM: 'missed', lO: 'only one', sum: '{n} {d} together',
      leave: 'Leave the duo', lvT: 'Leave the duo with {p}?',
      lvS: 'You keep your points and your streak. Past days still count.', lvGo: 'Leave', cancel: 'Cancel',
      e: { bad_code: 'This code does not work, or it is older than 48 h. Ask for a new one.', self: 'That is your own code.',
        taken: 'This person is already in a duo.', in_duo: 'You are already in a duo.', no_event: 'The event is over.',
        no_pseudo: 'Add a username to your account first.', net: 'No answer. Check your connection and try again.',
        expired: 'Your session expired: log in again.' }
    }
  };
  const lg = () => (localStorage.getItem('justdo-lang') === 'en' ? 'en' : 'fr');
  const T = () => TX[lg()];
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);
  const fill = (s, o) => s.replace(/\{(\w)\}/g, (m, k) => (o[k] == null ? m : o[k]));
  const p2 = (n) => String(n).padStart(2, '0');
  const dk = (d) => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  const ago = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return dk(d); };
  const today = () => dk(new Date());
  const read = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch (e) { return {}; } };
  const write = (v) => { try { localStorage.setItem(K, JSON.stringify(v)); } catch (e) { /* plein */ } };
  const auth = () => window.JustDoAuth || null;
  const me = () => (auth() && auth().user()) || null;
  const pending = () => localStorage.getItem(K_IN) || '';
  const say = (t) => { if (window.jdToast) window.jdToast(t); };
  const longDate = (k) => new Date(k + 'T12:00:00').toLocaleDateString(lg() === 'en' ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'long' });
  const DOT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const TWO = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="8.5" r="3.4"/><circle cx="16.5" cy="9.5" r="2.8"/>' +
    '<path d="M2 19c.8-3.6 3-5.2 6-5.2s5.2 1.6 6 5.2M15.5 14.2c3.2-.4 5.5 1 6.5 4.3"/></svg>';

  let down = false;                /* le serveur ne connait pas (encore) le duo */
  let busy = null, lastAt = 0;

  const live = () => { const s = read(), t = today(); return !down && !!s.event && t >= s.event.from && t <= s.event.to; };
  const mine = () => { const s = read(), u = me(); return u && s.uid === u.id ? s : {}; };
  const on = () => live() && !!mine().duo;
  const boost = () => { const s = read(); return s.event ? s.event.boost : 0; };

  /* ---------- Serveur ---------- */
  function rpc(fn, body) {
    const a = auth();
    if (!a) return Promise.reject(new Error('net'));
    const o = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) };
    const url = a.url + '/rest/v1/rpc/' + fn;
    if (!me()) o.headers.apikey = a.key;
    return (me() ? a.fetch(url, o) : fetch(url, o)).catch((e) => { throw new Error(e && e.code === 'expired' ? 'expired' : 'net'); })
      .then((r) => r.text().then((t) => {
        let j = null;
        try { j = t ? JSON.parse(t) : null; } catch (e) { j = null; }
        if (r.ok) return j;
        const e = new Error(j && T().e[j.message] ? j.message : 'net');
        e.status = r.status;
        throw e;
      }));
  }
  function acted(k) {
    try { return window.JustDoSerie.active().has(k); } catch (e) { return false; }
  }
  function sync(force) {
    if (busy) return busy;
    if (down || !auth() || navigator.onLine === false) return Promise.resolve();
    const u = me(), s = read(), t = today();
    const own = u && s.uid === u.id;
    const same = s.day === t && (u ? own : true);
    if (!force) {
      if (same && !(own && (s.duo || s.code))) return Promise.resolve();
      if (same && Date.now() - lastAt < 90000) return Promise.resolve();
    }
    lastAt = Date.now();
    busy = rpc('duo_sync', { p_day: t, p_today: acted(t), p_yest: acted(ago(1)) }).then((r) => {
      if (r && typeof r === 'object' && !Array.isArray(r)) apply(r, u, s, own);
    }).catch((e) => { if (e.status === 404) down = true; }).then(() => { busy = null; });
    return busy;
  }
  function apply(r, u, old, own) {
    const t = today();
    const s = { uid: u ? u.id : old.uid, day: t, at: Date.now(), event: r.event || null,
      duo: r.duo || null, code: r.code || null, ended: r.ended || null,
      both: u ? r.both || {} : old.both || {}, miss: u ? r.miss || [] : old.miss || [] };
    write(s);
    document.dispatchEvent(new CustomEvent('justdo:duo'));
    paint();
    if (!own) return;
    const L = T(), nb = s.event ? s.event.boost : 0;
    if (s.duo && !old.duo) {
      say(fill(L.tIn, { p: s.duo.name }));
    } else if (s.duo && s.both[t] && !(old.both || {})[t]) {
      const go = () => { if (window.JustDoFx) window.JustDoFx.win(); say(fill(L.tBoth, { n: nb, p: s.duo.name })); };
      if (window.JustDoAfter) window.JustDoAfter(go, 600); else go();
    } else if (old.duo && s.miss.length > (old.miss || []).length) {
      say(fill(L.tMiss, { p: old.duo.name }));
    } else if (old.duo && !s.duo && s.ended) {
      say(fill(L.tEnd, { p: s.ended.name }));
    }
  }

  /* ---------- Morceaux communs ---------- */
  function who(name, ok) {
    const L = T();
    return '<span class="du-w' + (ok ? ' ok' : '') + '"><i>' + (ok ? DOT : '') + '</i><b>' + esc(name) +
      '</b><small>' + esc(ok ? L.done : L.wait) + '</small></span>';
  }
  function statusHTML(s) {
    const L = T(), d = s.duo, o = { p: d.name, n: boost() };
    const tx = d.me_t && d.them_t ? L.sBoth : d.me_t ? L.sMe : d.them_t ? L.sThem : L.sNone;
    const late = !d.them_y ? L.late : !d.me_y ? L.lateMe : '';
    return '<div class="du-ws">' + who(L.you, d.me_t) + '<span class="du-l' + (d.me_t && d.them_t ? ' ok' : '') + '">+' + o.n + ' %</span>' +
      who(d.name, d.them_t) + '</div><p class="du-s">' + esc(fill(tx, o)) + '</p>' +
      (late ? '<p class="du-late">' + esc(fill(late, o)) + '</p>' : '');
  }
  const nudgeHTML = (s) => (s.duo.them_t ? '' : '<button type="button" class="hm-cd-b"' + (s.duo.nudged ? ' disabled' : '') +
    ' data-duo="nudge">' + esc(s.duo.nudged ? T().nudged : T().nudge) + '</button>');

  /* ---------- Accueil ---------- */
  function homeCardHTML() {
    const no = { on: false, html: '' };
    if (!live()) return no;
    const L = T(), s = mine(), ev = read().event;
    if (s.duo) {
      return { on: true, html: '<div class="hm-cd du-cd"><button type="button" class="hm-cd-h du-h" data-duo="open"><span class="hm-cd-i">' + TWO +
        '</span><b>' + esc(fill(L.with, { p: s.duo.name })) + '</b><i class="lb-go" aria-hidden="true"></i></button>' + statusHTML(s) +
        (s.duo.them_t ? '' : '<div class="hm-cd-acts">' + nudgeHTML(s) + '</div>') + '</div>' };
    }
    const card = (t, x, a, go, b, nope) => ({ on: false, html: '<div class="hm-cd du-cd"><div class="hm-cd-h"><span class="hm-cd-i">' + TWO +
      '</span><b>' + esc(t) + '</b></div><p>' + esc(x) + '</p><div class="hm-cd-acts"><button type="button" class="hm-cd-b" data-duo="' + a + '">' +
      esc(go) + '</button><button type="button" class="hm-cd-b alt" data-duo="' + b + '">' + esc(nope) + '</button></div></div>' });
    if (pending()) return card(L.inT, L.inS, 'in', L.inGo, 'inno', L.inNo);
    if (localStorage.getItem(K_NO) === ev.from) return no;
    let r = null;
    try { r = window.JustDoSerie.get(); } catch (e) { r = null; }
    if (!r || r.count < 2) return no;                     /* d'abord prendre le rythme */
    return card(L.pT, fill(L.pS, { d: longDate(ev.to), n: ev.boost }), 'open', L.pGo, 'no', L.pNo);
  }

  /* ---------- Onglet Duo (page Classement) ---------- */
  let slot = null, err = '', poll = 0;
  function rulesHTML() {
    const L = T(), n = { n: boost() };
    return '<ul class="du-r">' + ['g1', 'g2', 'g3', 'g4'].map((g) => '<li class="' + g + '"><b>' + esc(fill(L[g], n)) + '</b><span>' +
      esc(L[g + 's']) + '</span></li>').join('') + '</ul>';
  }
  function stripHTML(s) {
    const L = T(), out = [];
    for (let i = 13; i >= 0; i--) {
      const k = ago(i);
      const c = s.both[k] ? 'a' : s.miss.indexOf(k) >= 0 ? 'x' : k >= s.duo.since && k < today() ? 'o' : '-';
      out.push('<i class="sr-d s-' + c + (i ? '' : ' t') + '"></i>');
    }
    const n = Object.keys(s.both).filter((k) => k >= s.duo.since).length;
    return '<div class="du-st"><div class="du-sth"><b>' + esc(L.strip) + '</b><span>' + esc(fill(L.sum, { n: n, d: n > 1 ? L.days : L.day })) + '</span></div>' +
      '<div class="sr-strip">' + out.join('') + '</div><div class="sr-leg"><span><i class="sr-d s-a"></i>' + esc(L.lB) + '</span><span><i class="sr-d s-o"></i>' +
      esc(L.lO) + '</span><span><i class="sr-d s-x"></i>' + esc(L.lM) + '</span></div></div>';
  }
  function tabHTML() {
    const L = T(), s = mine(), ev = read().event, u = me();
    if (!ev) return '';
    const head = '<div class="lb-head"><p class="lb-tag">' + esc(L.tag) + '</p></div><p class="lb-when wk-r">' + esc(fill(L.until, { d: longDate(ev.to) })) + '</p>';
    const e = '<p class="lb-err du-err" role="alert"' + (err ? '' : ' hidden') + '>' + esc(err) + '</p>';
    if (s.duo) {
      return head + '<div class="du-box"><h3>' + esc(fill(L.with, { p: s.duo.name })) + '</h3>' + statusHTML(s) + nudgeHTML(s) + '</div>' + e +
        stripHTML(s) + rulesHTML() + '<button type="button" class="lb-rm du-lv" data-duo="leave">' + esc(L.leave) + '</button>';
    }
    const end = s.ended ? '<p class="lb-note">' + esc(fill(L.ended, { p: s.ended.name })) + '</p>' : '';
    const noP = u && String(u.pseudo || '').trim().length < 2;
    if (!u || noP) {
      return head + rulesHTML() + '<div class="du-box"><p class="du-s">' + esc(u ? L.needPseudo : L.needAcc) + '</p><button type="button" class="primary" data-duo="acc">' +
        esc(u ? L.accP : L.acc) + '</button></div>';
    }
    return head + end + rulesHTML() + e + '<div class="du-2"><div class="du-box"><h3>' + esc(s.code ? L.code : L.inv) + '</h3>' +
      (s.code ? '<div class="du-code" aria-label="' + esc(s.code.split('').join(' ')) + '">' + esc(s.code) + '</div><p class="du-s">' + esc(L.codeS) +
          '</p><div class="du-acts"><button type="button" class="primary" data-duo="share">' + esc(L.share) + '</button><button type="button" class="ghost" data-duo="copy">' + esc(L.copy) + '</button></div>'
        : '<p class="du-s">' + esc(L.invS) + '</p><button type="button" class="primary" data-duo="invite">' + esc(L.inv) + '</button>') + '</div>' +
      '<form class="du-box" data-duo-form><h3><label for="du-code">' + esc(L.have) + '</label></h3><div class="du-in"><input id="du-code" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="' +
      esc(L.ph) + '"><button type="submit" class="primary">' + esc(L.ok) + '</button></div></form></div>';
  }
  function paint() {
    if (!slot || !document.body.contains(slot)) return;
    const h = tabHTML();
    if (slot.__h === h) return;
    const i = slot.querySelector('#du-code');              /* un code en train d'etre tape reste */
    const v = i ? i.value : '', f = i && document.activeElement === i;
    slot.__h = h;
    slot.innerHTML = h;
    const j = slot.querySelector('#du-code');
    if (j && v) { j.value = v; }
    if (j && f) j.focus();
  }
  function show(el) {
    slot = el;
    slot.__h = null;
    err = '';
    paint();
    sync(true);
    clearInterval(poll);
    /* code envoye : on regarde si l'autre a accepte, tant que la page est ouverte */
    let n = 0;
    poll = setInterval(() => {
      if (!slot || !document.body.contains(slot) || !slot.offsetParent || ++n > 40) { clearInterval(poll); return; }
      if (!document.hidden && mine().code) sync(true);
    }, 10000);
  }
  function fail(e) { err = T().e[e.message] || T().e.net; if (slot) slot.__h = null; paint(); }

  /* ---------- Fenetres ---------- */
  function dialog(html) {
    let d = document.getElementById('du-dlg');
    if (!d) {
      d = document.createElement('dialog');
      d.id = 'du-dlg';
      document.body.appendChild(d);
      d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    }
    d.innerHTML = '<div class="dlg-in">' + html + '</div>';
    const x = d.querySelector('[data-x]');
    if (x) x.onclick = () => d.close();
    if (!d.open) d.showModal();
    return d;
  }
  function confirmJoin(code) {
    const L = T();
    err = '';
    return rpc('duo_peek', { p_code: code }).then((name) => {
      if (!name) { localStorage.removeItem(K_IN); throw new Error('bad_code'); }
      let r = { count: 0, jokers: 0 };
      try { r = window.JustDoSerie.get(); } catch (e) { /* ignore */ }
      const d = dialog('<div class="dlg-head"><h3>' + esc(fill(L.cfT, { p: name })) + '</h3></div>' + rulesHTML() +
        '<p class="du-s">' + esc(fill(L.cfS, { n: r.count, d: r.count > 1 ? L.days : L.day, j: r.jokers > 1 ? L.j2.replace('{n}', r.jokers) : r.jokers ? L.j1 : L.j0 })) + '</p>' +
        '<p class="lb-err" role="alert" hidden></p><div class="dlg-actions"><button type="button" class="ghost" data-x>' + esc(L.cfNo) +
        '</button><span class="sp"></span><button type="button" class="primary" data-go>' + esc(L.cfGo) + '</button></div>');
      const go = d.querySelector('[data-go]'), er = d.querySelector('.lb-err');
      go.onclick = () => {
        go.disabled = true;
        rpc('duo_join', { p_code: code, p_day: today() }).then(() => {
          localStorage.removeItem(K_IN);
          d.close();
          return (busy || Promise.resolve()).then(() => sync(true));
        }).catch((e) => { go.disabled = false; er.textContent = L.e[e.message] || L.e.net; er.hidden = false; });
      };
    });
  }
  function confirmLeave() {
    const L = T(), s = mine();
    if (!s.duo) return;
    const d = dialog('<div class="dlg-head"><h3>' + esc(fill(L.lvT, { p: s.duo.name })) + '</h3></div><p class="du-s">' + esc(L.lvS) +
      '</p><p class="lb-err" role="alert" hidden></p><div class="dlg-actions"><button type="button" class="ghost" data-x>' + esc(L.cancel) +
      '</button><span class="sp"></span><button type="button" class="primary lb-danger" data-go>' + esc(L.lvGo) + '</button></div>');
    const go = d.querySelector('[data-go]'), er = d.querySelector('.lb-err');
    go.onclick = () => {
      go.disabled = true;
      rpc('duo_leave', { p_day: today() }).then(() => { d.close(); return (busy || Promise.resolve()).then(() => sync(true)); })
        .catch((e) => { go.disabled = false; er.textContent = L.e[e.message] || L.e.net; er.hidden = false; });
    };
  }

  /* ---------- Gestes ---------- */
  const link = (c) => location.origin + location.pathname + '?duo=' + c;
  const openTab = () => { if (window.JustDoBoard) window.JustDoBoard.open('duo'); };
  const repaintHome = () => document.dispatchEvent(new CustomEvent('justdo:duo'));
  const A = {
    open: openTab,
    no: () => { localStorage.setItem(K_NO, read().event.from); repaintHome(); },
    inno: () => { localStorage.removeItem(K_IN); repaintHome(); },
    in: () => {
      const u = me();
      if (!u || String(u.pseudo || '').trim().length < 2) { openTab(); return null; }
      return confirmJoin(pending()).catch((e) => { openTab(); fail(e); });
    },
    acc: () => { if (window.justdoOpenAccount) window.justdoOpenAccount(); },
    invite: () => rpc('duo_invite').then((c) => {
      const s = read(); s.code = c; s.uid = me().id; write(s); err = ''; paint();
    }).catch(fail),
    copy: (b) => {
      const c = mine().code, ok = () => { b.textContent = T().copied; };
      if (navigator.clipboard) return navigator.clipboard.writeText(link(c)).then(ok, () => window.prompt('', link(c)));
      window.prompt('', link(c));
      return null;
    },
    share: (b) => {
      const c = mine().code, m = fill(T().msg, { n: boost(), c: c });
      if (navigator.share) return navigator.share({ text: m, url: link(c) }).catch(() => {});
      return A.copy(b.parentNode.querySelector('[data-duo="copy"]'));
    },
    nudge: () => rpc('duo_nudge', { p_day: today() }).then(() => {
      const s = read(); if (s.duo) { s.duo.nudged = true; write(s); }
      repaintHome(); paint();
    }).catch((e) => { say(T().e[e.message] || T().e.net); }),
    leave: confirmLeave
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-duo]');
    if (!b || b.disabled) return;
    const p = A[b.getAttribute('data-duo')](b);
    if (p && p.then) { b.disabled = true; p.then(() => { b.disabled = b.getAttribute('data-duo') === 'nudge'; }); }
  });
  document.addEventListener('submit', (e) => {
    const f = e.target.closest && e.target.closest('[data-duo-form]');
    if (!f) return;
    e.preventDefault();
    const c = f.querySelector('input').value.trim().toUpperCase(), b = f.querySelector('button');
    if (c.length < 6) { f.querySelector('input').focus(); return; }
    b.disabled = true;
    confirmJoin(c).catch(fail).then(() => { b.disabled = false; });
  });

  /* ---------- Quand ---------- */
  (function fromUrl() {
    let c = '';
    try { c = (new URLSearchParams(location.search).get('duo') || '').trim().toUpperCase(); } catch (e) { return; }
    if (!c) return;
    if (/^[A-Z0-9]{6}$/.test(c)) { try { localStorage.setItem(K_IN, c); } catch (e) { /* plein */ } }
    try {
      const u = new URL(location.href);
      u.searchParams.delete('duo');
      history.replaceState(null, '', u.pathname + u.search + u.hash);
    } catch (e) { /* */ }
  })();
  const onAct = () => setTimeout(() => { const s = mine(); if (s.duo && (s.day !== today() || !s.duo.me_t) && acted(today())) sync(true); }, 700);
  document.addEventListener('justdo:action', onAct);
  document.addEventListener('justdo:entry', onAct);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(false); });
  window.addEventListener('load', () => setTimeout(() => sync(false), 2500));
  window.addEventListener('online', () => sync(false));

  window.JustDoDuo = { live: live, ready: () => !down && !!read().at, on: on, boost: boost, homeCardHTML: homeCardHTML, show: show, sync: sync, title: () => T().title };
})();
