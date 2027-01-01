'use strict';

/* ==========================================================================
   Just do - Classement
   Chacun peut poster son rang (compte obligatoire) ; reposter met a jour
   sa ligne. Table Supabase "leaderboard" : voir supabase/classement.sql
   (lecture publique, ecriture de sa propre ligne seulement, controles
   cote serveur).
   Trois onglets : la semaine (remise a zero le dimanche a minuit, points sans
   bonus de serie, table lb_week), le total, et le duo (duo.js) pendant un
   evenement. Tant que le serveur ne connait pas la semaine (404), seul le
   total s'affiche, comme avant.
   ========================================================================== */
(function () {
  const KP = 'justdo-lb-posted';
  const LIMIT = 100;

  const TX = {
    fr: {
      title: 'Classement', players: 'joueurs', player: 'joueur',
      tag: 'Qui est le plus discipliné ?',
      post: 'Montre ton rang', update: 'Mettre à jour mon rang',
      postedAgo: 'Posté ', you: 'toi',
      empty: 'Personne n\'a encore posté son rang. Sois le premier.',
      err: 'Classement indisponible pour le moment.',
      retry: 'Réessayer', loading: 'Chargement…',
      days: 'j', streak: 'série',
      needAcc: 'Il te faut un compte',
      needAccBody: 'Ton rang est lié à ton compte : c\'est ce qui rend le ' +
        'classement fiable. Crée-le en 30 secondes, puis reviens ici.',
      openAcc: 'Créer un compte ou me connecter',
      cancel: 'Annuler', confirm: 'Poster mon rang', confirmUp: 'Mettre à jour',
      honest: 'Cette app est faite avant tout pour toi. Tricher revient ' +
        'à te mentir à toi-même. De toute façon, on saura 😉',
      pseudo: 'Ton nom dans le classement : le pseudo de ton compte',
      noPseudo: 'Ton compte n\'a pas encore de pseudo (2 caractères minimum). ' +
        'Ajoute-le dans ton compte : c\'est lui qui apparaîtra dans le classement.',
      setPseudo: 'Ajouter mon pseudo',
      sending: 'Envoi…', ok: 'Ton rang est en ligne.',
      fail: 'Échec de l\'envoi. Vérifie ta connexion et réessaie.',
      expired: 'Ta session a expiré : reconnecte-toi.',
      now: 'à l\'instant', min: 'il y a {n} min', h: 'il y a {n} h',
      d: 'il y a {n} j',
      remove: 'Retirer mon profil du classement',
      rmTitle: 'Retirer ton profil ?',
      rmBody: 'Ta ligne disparaît du classement pour tout le monde. ' +
        'Ton compte, tes données et ton rang dans l\'app ne bougent pas. ' +
        'Tu pourras reposter quand tu veux.',
      rmGo: 'Retirer', rmOk: 'Ton profil a été retiré du classement.',
      rmFail: 'Échec de la suppression. Vérifie ta connexion et réessaie.',
      taken: 'Ce pseudo est déjà utilisé dans le classement. Change le pseudo ' +
        'de ton compte, puis reposte.',
      kick: 'Supprimer du classement', kickTitle: 'Supprimer {p} ?',
      kickBody: 'Sa ligne disparaît du classement. S\'il reposte, il ' +
        'reviendra marqué douteux, donc invisible pour les autres joueurs.',
      kickGo: 'Supprimer', kickOk: '{p} a été retiré du classement.',
      doubt: 'douteux',
      place: 'Place', points: 'Points', streakT: 'Série', bonus: 'Bonus de série',
      left: 'Encore {n} pts avant {r}', top: 'Dernier rang atteint',
      kept: 'Son rang est acquis à vie. Ses points, eux, baissent quand la série s\'arrête.',
      keptMe: 'Ton rang est acquis à vie. Tes points, eux, baissent quand la série s\'arrête.',
      more: '{n} pts de plus que toi', less: '{n} pts de moins que toi',
      same: 'Autant de points que toi',
      seen: 'Rang mis à jour ', close: 'Fermer',
      tWeek: 'Semaine', tAll: 'Total',
      wTag: 'Tout le monde repart de zéro.', wReset: 'Remise à zéro dans {t}', dd: 'j', hh: 'h', mm: 'min',
      wMine: 'pts cette semaine', wDays: 'Jours actifs : {n} sur 7. Le bonus de série ne compte pas ici : un nouveau a les mêmes chances.',
      wWould: 'Avec ça, tu serais {n}.', wNext: 'Encore {n} pts pour passer devant {p}.', wFirst: 'Tu es en tête. Ça se garde jusqu\'à dimanche minuit.',
      wZero: 'Note une habitude ou fais un pomodoro : tes premiers points te placent.',
      wJoin: 'Participer', wOn: 'Mis à jour tout seul, chaque semaine.', wLeave: 'Ne plus participer',
      wAskT: 'Participer au classement de la semaine ?', wAsk: 'Ton pseudo, ton rang et tes points de la semaine seront visibles par tous. Ils se mettent à jour tout seuls, et tu arrêtes quand tu veux.',
      wEmpty: 'La semaine commence. La première place est libre.', wLast: 'Semaine dernière : ',
      ord: (n) => (n === 1 ? 'à la 1re place' : 'à la ' + n + 'e place')
    },
    en: {
      title: 'Leaderboard', players: 'players', player: 'player',
      tag: 'Who is the most disciplined?',
      post: 'Show your rank', update: 'Update my rank',
      postedAgo: 'Posted ', you: 'you',
      empty: 'Nobody has posted their rank yet. Be the first.',
      err: 'Leaderboard unavailable right now.',
      retry: 'Retry', loading: 'Loading…',
      days: 'd', streak: 'streak',
      needAcc: 'You need an account',
      needAccBody: 'Your rank is tied to your account: that is what keeps ' +
        'the leaderboard reliable. It takes 30 seconds, then come back here.',
      openAcc: 'Create an account or log in',
      cancel: 'Cancel', confirm: 'Post my rank', confirmUp: 'Update',
      honest: 'This app is made for you first. Cheating means lying ' +
        'to yourself. And anyway, we will know 😉',
      pseudo: 'Your name on the leaderboard: your account username',
      noPseudo: 'Your account has no username yet (2 characters minimum). ' +
        'Add it in your account: that is the name shown on the leaderboard.',
      setPseudo: 'Add my username',
      sending: 'Sending…', ok: 'Your rank is live.',
      fail: 'Could not send. Check your connection and try again.',
      expired: 'Your session expired: log in again.',
      now: 'just now', min: '{n} min ago', h: '{n} h ago', d: '{n} d ago',
      remove: 'Remove my profile from the leaderboard',
      rmTitle: 'Remove your profile?',
      rmBody: 'Your row disappears from the leaderboard for everyone. ' +
        'Your account, your data and your rank in the app stay as they are. ' +
        'You can post again whenever you want.',
      rmGo: 'Remove', rmOk: 'Your profile was removed from the leaderboard.',
      rmFail: 'Could not remove it. Check your connection and try again.',
      taken: 'This username is already on the leaderboard. Change your ' +
        'account username, then post again.',
      kick: 'Remove from leaderboard', kickTitle: 'Remove {p}?',
      kickBody: 'Their row disappears from the leaderboard. If they post ' +
        'again, they come back flagged, so hidden from other players.',
      kickGo: 'Remove', kickOk: '{p} was removed from the leaderboard.',
      doubt: 'suspicious',
      place: 'Place', points: 'Points', streakT: 'Streak', bonus: 'Streak bonus',
      left: '{n} pts to go before {r}', top: 'Highest rank reached',
      kept: 'Their rank is kept for life. Points go down when the streak ends.',
      keptMe: 'Your rank is kept for life. Points go down when the streak ends.',
      more: '{n} pts more than you', less: '{n} pts less than you',
      same: 'Same points as you',
      seen: 'Rank updated ', close: 'Close',
      tWeek: 'Week', tAll: 'All time',
      wTag: 'Everyone starts from zero.', wReset: 'Resets in {t}', dd: 'd', hh: 'h', mm: 'min',
      wMine: 'pts this week', wDays: 'Active days: {n} of 7. The streak bonus does not count here: newcomers have the same chances.',
      wWould: 'That would put you {n}.', wNext: '{n} more pts to pass {p}.', wFirst: 'You are in the lead. Hold it until Sunday midnight.',
      wZero: 'Log a habit or do a pomodoro: your first points put you on the board.',
      wJoin: 'Join', wOn: 'Updated by itself, every week.', wLeave: 'Stop taking part',
      wAskT: 'Join the weekly leaderboard?', wAsk: 'Your username, your rank and your points of the week will be visible to everyone. They update by themselves, and you can stop whenever you want.',
      wEmpty: 'The week is starting. First place is free.', wLast: 'Last week: ',
      ord: (n) => 'in ' + n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th') + ' place'
    }
  };
  const lg = () => (localStorage.getItem('justdo-lang') === 'en' ? 'en' : 'fr');
  const T = () => TX[lg()];
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);
  const auth = () => window.JustDoAuth || null;
  const me = () => (auth() && auth().user()) || null;
  const SEL = 'select=user_id,pseudo,rank_id,points,streak,updated_at';

  function ago(ts) {
    const L = T();
    const s = Math.max(0, (Date.now() - ts) / 1000);
    if (s < 60) return L.now;
    if (s < 3600) return L.min.replace('{n}', Math.floor(s / 60));
    if (s < 86400) return L.h.replace('{n}', Math.floor(s / 3600));
    return L.d.replace('{n}', Math.floor(s / 86400));
  }
  function rankOf(id) {
    const list = window.rangsList ? window.rangsList() : [];
    return list[id] || list[0] || { id: 0, color: '#8c8c96', name: '?' };
  }

  /* ---------- Requetes ---------- */
  function api(path, opts) {
    const a = auth();
    if (!a) return Promise.reject(new Error('noauth'));
    const url = a.url + '/rest/v1/' + path;
    if (me()) return a.fetch(url, opts || {});
    const o = Object.assign({}, opts || {});
    o.headers = Object.assign({}, o.headers || {}, { apikey: a.key });
    return fetch(url, o);
  }
  /* Badge Owner : liste publique des comptes owner ; si c'est moi,
     le serveur me donne aussi les comptes marques douteux */
  function loadOwners() {
    const u = me();
    const out = { ids: [], me: false, flagged: [] };
    return api('lb_owners?select=user_id', { method: 'GET' })
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => {
        out.ids = rows.map((x) => x.user_id);
        out.me = !!(u && out.ids.indexOf(u.id) >= 0);
        if (!out.me) return out;
        return api('rpc/lb_flagged', { method: 'POST',
          headers: { 'Content-Type': 'application/json' }, body: '{}' })
          .then((r) => (r.ok ? r.json() : []))
          .then((f) => { out.flagged = Array.isArray(f) ? f : []; return out; });
      }).catch(() => out);
  }
  function kickRank(id) {
    return auth().fetch(auth().url + '/rest/v1/leaderboard?user_id=eq.' +
      encodeURIComponent(id), { method: 'DELETE', headers: { Prefer: 'return=minimal' } })
      .then((r) => { if (!r.ok) throw new Error('srv ' + r.status); });
  }
  function loadBoard() {
    return Promise.all([loadBoard0(), loadOwners()]).then((a) => {
      a[0].owners = a[1];
      return a[0];
    });
  }
  /* Ordre : le rang d'abord, les points ensuite. Un rang est acquis a vie
     alors que les points baissent quand la serie casse (multiplicateur) :
     trier par points seuls mettait un rang plus bas devant un plus haut. */
  function loadBoard0() {
    const u = me();
    const top = api('leaderboard?' + SEL + '&order=rank_id.desc,points.desc,updated_at.asc&limit=' +
      LIMIT, { method: 'GET', headers: { Prefer: 'count=exact' } })
      .then((r) => {
        if (!r.ok) throw new Error('srv ' + r.status);
        const cr = r.headers.get('content-range') || '';
        const total = parseInt(cr.split('/')[1], 10);
        return r.json().then((rows) => ({ rows: rows, total: isFinite(total) ? total : rows.length }));
      });
    return top.then((b) => {
      if (!u || b.rows.some((x) => x.user_id === u.id)) return b;
      /* hors du top : on cherche sa ligne et sa place */
      return api('leaderboard?' + SEL + '&user_id=eq.' + encodeURIComponent(u.id),
        { method: 'GET' }).then((r) => (r.ok ? r.json() : []))
        .then((mine) => {
          if (!mine[0]) return b;
          const rk = mine[0].rank_id | 0;
          return api('leaderboard?select=user_id&or=(rank_id.gt.' + rk +
            ',and(rank_id.eq.' + rk + ',points.gt.' + (+mine[0].points || 0) + '))',
            { method: 'HEAD', headers: { Prefer: 'count=exact' } })
            .then((r) => {
              const n = parseInt((r.headers.get('content-range') || '').split('/')[1], 10);
              b.mine = Object.assign({ pos: isFinite(n) ? n + 1 : null }, mine[0]);
              return b;
            });
        }).catch(() => b);
    });
  }
  function postRank() {
    const u = me();
    const st = window.rangsStats ? window.rangsStats() : null;
    if (!u || !st) return Promise.reject(new Error('noauth'));
    /* envoi par la fonction serveur lb_post : elle prend l'id et le
       pseudo du compte elle-meme (rien a falsifier cote app) */
    const body = {
      p_rank: st.rankId | 0,
      p_points: Math.max(0, Math.round(st.points)),
      p_streak: Math.max(0, st.streak | 0),
      p_doubts: window.rangsDoubts ? Math.min(999, window.rangsDoubts()) : 0
    };
    return auth().fetch(auth().url + '/rest/v1/rpc/lb_post', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }).then((r) => {
      if (!r.ok) {
        const e = new Error('srv ' + r.status);
        e.status = r.status;
        throw e;
      }
      localStorage.setItem(KP, String(Date.now()));
    });
  }

  function removeRank() {
    const u = me();
    if (!u) return Promise.reject(new Error('noauth'));
    return auth().fetch(auth().url + '/rest/v1/leaderboard?user_id=eq.' +
      encodeURIComponent(u.id), {
      method: 'DELETE',
      headers: { Prefer: 'return=minimal' }
    }).then((r) => {
      if (!r.ok) throw new Error('srv ' + r.status);
      localStorage.removeItem(KP);
    });
  }

  /* ---------- La semaine ---------- */
  const KW = 'justdo-lb-week';     /* { on, week, pts, days, at } */
  const wRead = () => { try { return JSON.parse(localStorage.getItem(KW)) || {}; } catch (e) { return {}; } };
  const wWrite = (v) => { try { localStorage.setItem(KW, JSON.stringify(v)); } catch (e) { /* plein */ } };
  const p2 = (n) => String(n).padStart(2, '0');
  /* les 7 jours, du lundi au dimanche, a l'heure de la personne */
  function weekKeys() {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - (d.getDay() + 6) % 7);
    const out = [];
    for (let i = 0; i < 7; i++) {
      out.push(d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()));
      d.setDate(d.getDate() + 1);
    }
    return out;
  }
  function myWeek() {
    const k = weekKeys(), now = (new Date().getDay() + 6) % 7;
    let act = new Set();
    try { act = window.JustDoSerie.active(); } catch (e) { /* ignore */ }
    const on = k.map((d, i) => i <= now && act.has(d));
    return { week: k[0], now: now, on: on, days: on.filter(Boolean).length,
      pts: window.rangsWeekPoints ? Math.min(20000, window.rangsWeekPoints(k.slice(0, now + 1))) : 0 };
  }
  const rpc = (fn, body) => api('rpc/' + fn, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  function weekPost() {
    const w = myWeek(), st = window.rangsStats ? window.rangsStats() : { rankId: 0 };
    return rpc('lb_week_post', { p_week: w.week, p_points: w.pts, p_days: w.days, p_rank: st.rankId | 0,
      p_doubts: window.rangsDoubts ? Math.min(999, window.rangsDoubts()) : 0 }).then((r) => {
      if (!r.ok) { const e = new Error('srv ' + r.status); e.status = r.status; throw e; }
      wWrite({ on: true, week: w.week, pts: w.pts, days: w.days, at: Date.now() });
    });
  }
  /* inscrit : les points suivent tout seuls, sans requete inutile */
  let weekT = 0;
  const weekStale = () => {
    const c = wRead();
    if (!c.on || !me()) return false;
    const w = myWeek();
    return c.week !== w.week ? w.pts > 0 : (c.pts !== w.pts || c.days !== w.days);
  };
  function weekSoon(ms) {
    clearTimeout(weekT);
    if (!wRead().on) return;
    const wait = Math.max(ms, 120000 - (Date.now() - (wRead().at || 0)));
    weekT = setTimeout(() => { if (weekStale()) weekPost().catch(() => {}); }, wait);
  }
  document.addEventListener('justdo:action', () => weekSoon(15000));
  document.addEventListener('justdo:entry', () => weekSoon(15000));
  document.addEventListener('justdo:duo', () => weekSoon(15000));
  window.addEventListener('load', () => setTimeout(() => weekSoon(0), 6000));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && weekStale()) { clearTimeout(weekT); weekPost().catch(() => {}); }
  });

  let view = 'week';               /* 'week' | 'all' | 'duo' */
  let weekOff = false;             /* le serveur ne connait pas la semaine */
  /* l'onglet Semaine n'apparait qu'une fois la reponse du serveur connue :
     sinon il s'affiche un instant puis disparait */
  let wantWeek = false;            /* ouvert avant la reponse : Semaine des qu'elle arrive */
  const hasWeek = () => !weekOff && !!(window.JustDoDuo && window.JustDoDuo.ready());
  let wk = { status: 'idle', data: null };
  function loadWeek() {
    wk.status = 'loading';
    render();
    const before = weekStale() ? weekPost().catch(() => {}) : Promise.resolve();
    before.then(() => Promise.all([rpc('lb_week_board', { p_week: weekKeys()[0] }), loadOwners()])).then((a) => {
      if (a[0].status === 404) { weekOff = true; if (view === 'week') { view = 'all'; refresh(); } return null; }
      if (!a[0].ok) throw new Error('srv ' + a[0].status);
      return a[0].json().then((d) => {
        if (!d || !Array.isArray(d.rows)) { weekOff = true; if (view === 'week') { view = 'all'; refresh(); } return; }
        d.owners = a[1];
        /* deja inscrit depuis un autre appareil */
        if (d.mine && !wRead().on) wWrite({ on: true, week: weekKeys()[0], pts: d.mine.points, days: d.mine.days, at: Date.now() });
        wk = { status: 'ok', data: d };
        render();
      });
    }).catch(() => { wk = { status: 'error', data: null }; render(); });
  }
  function leftTx() {
    const L = T(), e = new Date();
    e.setHours(24, 0, 0, 0);
    e.setDate(e.getDate() + (7 - ((new Date().getDay() + 6) % 7) - 1));
    const m = Math.max(1, Math.round((e - Date.now()) / 60000)), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60);
    return L.wReset.replace('{t}', d ? d + ' ' + L.dd + (h ? ' ' + h + ' ' + L.hh : '') : h ? h + ' ' + L.hh + (m % 60 ? ' ' + m % 60 + ' ' + L.mm : '') : m + ' ' + L.mm);
  }
  function weekRow(x, mine, ow) {
    const L = T(), rk = rankOf(x.rank_id);
    return '<li class="lb-row' + (mine ? ' me' : '') + (x.pos <= 3 ? ' m' + x.pos : '') + '" style="--rc:' + rk.color + ';--i:' + Math.min(x.pos, 12) + '">' +
      '<span class="lb-pos">' + x.pos + '</span><span class="lb-who flat"><b><span class="lb-name">' + esc(x.pseudo) + '</span>' +
      (ow && ow.ids.indexOf(x.user_id) >= 0 ? '<span class="lb-owner">Owner</span>' : '') + (mine ? ' <small>(' + esc(L.you) + ')</small>' : '') +
      '</b><span class="lb-rk"><i></i>' + esc(rk.name) + '</span></span><span class="lb-st"><span class="lb-fl">' + (x.points | 0) + ' pts</span><small>' +
      (x.days | 0) + ' / 7 ' + esc(L.days) + '</small></span>' +
      (ow && ow.me && !mine ? '<button type="button" class="lb-kick" data-lb="wkick" data-id="' + esc(x.user_id) + '" data-name="' + esc(x.pseudo) +
        '" aria-label="' + esc(L.kick) + ' : ' + esc(x.pseudo) + '">' + TRASH + '</button>' : '') + '</li>';
  }
  function weekHTML() {
    const L = T(), u = me(), w = myWeek(), d = wk.data, inn = !!(u && wRead().on);
    const mine = d && d.mine, rows = d ? d.rows : [];
    let tx = '';
    if (!w.pts) tx = L.wZero;
    else if (mine && mine.pos === 1) tx = L.wFirst;
    else if (mine) {
      const up = rows.find((x) => x.pos === mine.pos - 1);
      if (up) tx = L.wNext.replace('{n}', Math.max(1, up.points - mine.points + 1)).replace('{p}', up.pseudo);
    } else if (d && (rows.length < 50 || rows[rows.length - 1].points < w.pts)) {
      tx = L.wWould.replace('{n}', L.ord(rows.filter((x) => x.points >= w.pts).length + 1));
    }
    const card = '<div class="wk-me"><div class="wk-t"><b>' + w.pts + ' <small>' + esc(L.wMine) + '</small></b>' +
      (mine ? '<span class="wk-p">#' + mine.pos + '</span>' : '') + '</div><div class="wk-d" aria-hidden="true">' +
      w.on.map((x, i) => '<i class="' + (x ? 'on' : '') + (i === w.now ? ' now' : '') + '"></i>').join('') + '</div>' +
      (tx ? '<p class="wk-s"><b>' + esc(tx) + '</b></p>' : '') + '<p class="wk-s">' + esc(L.wDays.replace('{n}', w.days)) + '</p>' +
      (inn ? '<p class="wk-s">' + esc(L.wOn) + '</p>' : '<button type="button" class="primary" data-lb="wjoin">' + esc(L.wJoin) + '</button>') + '</div>';
    let body = '';
    if (wk.status === 'error') body = '<p class="lb-note">' + esc(L.err) + ' <button type="button" class="lb-link" data-lb="wreload">' + esc(L.retry) + '</button></p>';
    else if (!d) body = '<p class="lb-note">' + esc(L.loading) + '</p>';
    else if (!rows.length) body = '<p class="lb-note">' + esc(L.wEmpty) + '</p>';
    else {
      body = '<ol class="lb-list">' + rows.map((x) => weekRow(x, u && x.user_id === u.id, d.owners)).join('') + '</ol>';
      if (mine && mine.pos > rows.length) body += '<ol class="lb-list lb-mine"><li class="lb-gap" aria-hidden="true">⋯</li>' + weekRow(mine, true, d.owners) + '</ol>';
    }
    const last = d && d.last && d.last.length ? '<p class="wk-last">' + esc(L.wLast) + d.last.map((x, i) =>
      '<b>' + (i + 1) + '.</b> ' + esc(x.pseudo) + ' (' + (x.points | 0) + ')').join(' · ') + '</p>' : '';
    return '<section class="lb"><div class="lb-head"><p class="lb-tag">' + esc(L.wTag) + '</p></div><p class="lb-when wk-r">' + esc(leftTx() +
      (d ? ' · ' + d.total + ' ' + (d.total > 1 ? L.players : L.player) : '')) + '</p>' + card +
      (state.msg ? '<p class="lb-msg">' + esc(state.msg) + '</p>' : '') + body + last +
      (inn ? '<button type="button" class="lb-rm wk-out" data-lb="wleave">' + esc(L.wLeave) + '</button>' : '') + '</section>';
  }
  function openWeek() {
    const L = T();
    if (gate(L.wJoin)) return;
    const dlg = dialog();
    dlg.innerHTML = '<div class="dlg-in"><div class="dlg-head"><h3>' + esc(L.wAskT) + '</h3></div><p class="lb-p">' + esc(L.wAsk) +
      '</p><p class="lb-honest">' + esc(L.honest) + '</p><p class="lb-err" hidden></p><div class="dlg-actions"><button type="button" class="ghost" data-x>' +
      esc(L.cancel) + '</button><span class="sp"></span><button type="button" class="primary" data-go>' + esc(L.wJoin) + '</button></div></div>';
    const go = dlg.querySelector('[data-go]'), err = dlg.querySelector('.lb-err');
    dlg.querySelector('[data-x]').onclick = () => dlg.close();
    go.onclick = () => {
      go.disabled = true;
      weekPost().then(() => { dlg.close(); if (window.JustDoFx) window.JustDoFx.win(); loadWeek(); }).catch((e) => {
        go.disabled = false;
        err.textContent = e && e.code === 'expired' ? L.expired : e && e.status === 409 ? L.taken : e && e.status === 400 ? L.noPseudo : L.fail;
        err.hidden = false;
      });
    };
    dlg.showModal();
  }
  function leaveWeek() {
    const c = wRead();
    wWrite({});
    clearTimeout(weekT);
    rpc('lb_week_leave').then((r) => { if (!r.ok) throw new Error('srv'); loadWeek(); })
      .catch(() => { wWrite(c); state.msg = T().rmFail; render(); setTimeout(() => { state.msg = ''; render(); }, 4000); });
  }

  /* ---------- Rendu ---------- */
  let root = null, slot = null;
  let state = { status: 'idle', data: null, msg: '' };

  const FLAME = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c1 3.5 5 5.5 5 ' +
    '10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5.2 1.6 1 2.6 2 3 0-3 .5-6 1-8.5z"/></svg>';

  const TRASH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V4.5h4V7' +
    'M7 7l1 13h8l1-13"/></svg>';
  function rowHTML(x, pos, mine, ow) {
    const L = T();
    const rk = rankOf(x.rank_id);
    const medal = pos <= 3 ? ' m' + pos : '';
    const isOwner = !!(ow && ow.ids.indexOf(x.user_id) >= 0);
    const doubt = !!(ow && ow.me && ow.flagged.indexOf(x.user_id) >= 0);
    return '<li class="lb-row' + (mine ? ' me' : '') + medal + (doubt ? ' flag' : '') +
      '" style="--rc:' + rk.color + ';--i:' + Math.min(pos, 12) + '">' +
      '<span class="lb-pos">' + (pos || '–') + '</span>' +
      '<button type="button" class="lb-who" data-lb="open" data-id="' + esc(x.user_id) +
        '" aria-haspopup="dialog"><b><span class="lb-name">' + esc(x.pseudo) + '</span>' +
        (isOwner ? '<span class="lb-owner">Owner</span>' : '') +
        (doubt ? '<span class="lb-doubt">' + esc(L.doubt) + '</span>' : '') +
        (mine ? ' <small>(' + esc(L.you) + ')</small>' : '') +
        '</b><span class="lb-rk"><i></i>' + esc(rk.name) + '</span></button>' +
      '<span class="lb-st"><span class="lb-fl">' + FLAME + (x.streak | 0) + ' ' + L.days +
        '</span><small>' + (x.points | 0) + ' pts</small></span><i class="lb-go" aria-hidden="true"></i>' +
      (ow && ow.me && !mine ? '<button type="button" class="lb-kick" data-lb="kick" ' +
        'data-id="' + esc(x.user_id) + '" data-name="' + esc(x.pseudo) + '" aria-label="' +
        esc(L.kick) + ' : ' + esc(x.pseudo) + '">' + TRASH + '</button>' : '') + '</li>';
  }

  function tabsHTML() {
    const L = T(), duo = !!(window.JustDoDuo && window.JustDoDuo.live());
    const t = [].concat(hasWeek() ? [['week', L.tWeek]] : [], [['all', L.tAll]], duo ? [['duo', window.JustDoDuo.title()]] : []);
    return t.length < 2 ? '' : t.map((x) => '<button type="button" data-lb="tab" data-v="' + x[0] + '" class="' + (view === x[0] ? 'on' : '') +
      '" aria-pressed="' + (view === x[0]) + '">' + esc(x[1]) + '</button>').join('');
  }
  function paintTabs() {
    if (!root) return;
    const sw = root.querySelector('.lb-sw'), h = tabsHTML();
    if (sw.__h !== h) { sw.__h = h; sw.innerHTML = h; }
    sw.hidden = !h;
  }
  function render() {
    if (!slot || !document.body.contains(slot)) return;
    paintTabs();
    if (view === 'duo') return;                       /* duo.js dessine son onglet */
    if (view === 'week') { slot.innerHTML = weekHTML(); return; }
    const L = T();
    const u = me();
    let posted = parseInt(localStorage.getItem(KP) || '0', 10) || 0;
    const d0 = state.data;
    const onBoard = !!(u && d0 && (d0.mine || d0.rows.some((x) => x.user_id === u.id)));
    if (u && d0 && !onBoard) posted = 0;
    let body = '';
    if (state.status === 'loading' && !state.data) {
      body = '<p class="lb-note">' + esc(L.loading) + '</p>';
    } else if (state.status === 'error') {
      body = '<p class="lb-note">' + esc(L.err) + ' <button type="button" class="lb-link" ' +
        'data-lb="reload">' + esc(L.retry) + '</button></p>';
    } else if (state.data) {
      const d = state.data;
      if (!d.rows.length) {
        body = '<p class="lb-note">' + esc(L.empty) + '</p>';
      } else {
        body = '<ol class="lb-list">' + d.rows.map((x, i) =>
          rowHTML(x, i + 1, u && x.user_id === u.id, d.owners)).join('') + '</ol>';
        if (d.mine) {
          body += '<ol class="lb-list lb-mine"><li class="lb-gap" aria-hidden="true">⋯</li>' +
            rowHTML(d.mine, d.mine.pos, true, d.owners) + '</ol>';
        }
      }
    }
    const total = state.data ? state.data.total : 0;
    slot.innerHTML = '<section class="lb">' +
      '<div class="lb-head"><p class="lb-tag">' + esc(L.tag) + '</p>' +
      (state.data ? '<span class="lb-count">' + total + ' ' +
        esc(total > 1 ? L.players : L.player) + '</span>' : '') + '</div>' +
      '<div class="lb-cta"><button type="button" class="primary lb-post" data-lb="post">' +
      esc(posted && u ? L.update : L.post) + '</button>' +
      (posted && u ? '<span class="lb-when">' + esc(L.postedAgo + ago(posted)) + '</span>' : '') +
      '</div>' +
      (onBoard ? '<button type="button" class="lb-rm" data-lb="remove">' +
        esc(L.remove) + '</button>' : '') +
      (state.msg ? '<p class="lb-msg">' + esc(state.msg) + '</p>' : '') +
      body + '</section>';
  }

  function refresh() {
    state.status = 'loading';
    render();
    loadBoard().then((d) => {
      state = { status: 'ok', data: d, msg: state.msg };
      render();
    }).catch(() => {
      state = { status: 'error', data: null, msg: '' };
      render();
    });
  }

  /* ---------- Fenetre : poster ---------- */
  function dialog() {
    let dlg = document.getElementById('lb-dlg');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'lb-dlg';
      document.body.appendChild(dlg);
      dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    }
    return dlg;
  }

  /* compte et pseudo obligatoires : renvoie true si une fenetre l'explique */
  function gate(title) {
    const L = T();
    const u = me();
    const ok = u && String(u.pseudo || '').trim().length >= 2;
    if (ok) return false;
    const dlg = dialog();
    /* le nom du classement est celui du compte : sans pseudo, on renvoie
       vers le compte (le serveur relit de toute facon le profil) */
    dlg.innerHTML = '<div class="dlg-in"><div class="dlg-head"><h3>' + esc(u ? title : L.needAcc) +
      '</h3></div><p class="lb-p">' + esc(u ? L.noPseudo : L.needAccBody) + '</p>' +
      '<div class="dlg-actions"><button type="button" class="ghost" data-x>' +
      esc(L.cancel) + '</button><span class="sp"></span><button type="button" ' +
      'class="primary" data-acc>' + esc(u ? L.setPseudo : L.openAcc) + '</button></div></div>';
    dlg.querySelector('[data-x]').onclick = () => dlg.close();
    dlg.querySelector('[data-acc]').onclick = () => {
      dlg.close();
      if (window.justdoOpenAccount) window.justdoOpenAccount();
    };
    dlg.showModal();
    return true;
  }

  function openPost() {
    const L = T();
    if (gate(L.post)) return;
    const dlg = dialog();
    const u = me();
    const st = window.rangsStats ? window.rangsStats() : { rankId: 0, points: 0, streak: 0 };
    const rk = rankOf(st.rankId);
    const posted = !!localStorage.getItem(KP);
    const pseudo = String(u.pseudo || '').trim().replace(/\s+/g, ' ').slice(0, 24);
    dlg.innerHTML = '<div class="dlg-in lb-dlg">' +
      '<div class="lb-card" style="--rc:' + rk.color + '">' +
      '<div class="lb-card-art">' + (window.rangsArt ? window.rangsArt(rk.id, rk.color) : '') +
      '</div><div><div class="lb-card-who">' + esc(pseudo) + '</div>' +
      '<span class="lb-rk"><i></i>' + esc(rk.name) + '</span>' +
      '<div class="lb-card-n">' + (st.points | 0) + ' pts</div>' +
      '<div class="lb-card-s">' + FLAME + (st.streak | 0) + ' ' + esc(L.days) + ' ' +
      esc(L.streak) + '</div></div></div>' +
      '<p class="lb-lab">' + esc(L.pseudo) + '</p><p class="lb-err" hidden></p>' +
      '<p class="lb-honest">' + esc(L.honest) + '</p>' +
      '<div class="dlg-actions"><button type="button" class="ghost" data-x>' + esc(L.cancel) +
      '</button><span class="sp"></span><button type="button" class="primary" data-go>' +
      esc(posted ? L.confirmUp : L.confirm) + '</button></div></div>';
    const err = dlg.querySelector('.lb-err');
    const go = dlg.querySelector('[data-go]');
    dlg.querySelector('[data-x]').onclick = () => dlg.close();
    go.onclick = () => {
      go.disabled = true;
      go.textContent = L.sending;
      postRank().then(() => {
        dlg.close();
        state.msg = L.ok;
        refresh();
        setTimeout(() => { state.msg = ''; render(); }, 4000);
      }).catch((e) => {
        go.disabled = false;
        go.textContent = posted ? L.confirmUp : L.confirm;
        err.textContent = e && e.code === 'expired' ? L.expired
          : e && e.status === 409 ? L.taken
            : e && e.status === 400 ? L.noPseudo
              : L.fail + (e && e.status ? ' (' + e.status + ')' : '');
        err.hidden = false;
      });
    };
    dlg.showModal();
  }

  function openRemove() {
    const L = T();
    const dlg = dialog();
    dlg.innerHTML = '<div class="dlg-in"><div class="dlg-head"><h3>' + esc(L.rmTitle) +
      '</h3></div><p class="lb-p">' + esc(L.rmBody) + '</p><p class="lb-err" hidden></p>' +
      '<div class="dlg-actions"><button type="button" class="ghost" data-x>' +
      esc(L.cancel) + '</button><span class="sp"></span><button type="button" ' +
      'class="primary lb-danger" data-go>' + esc(L.rmGo) + '</button></div></div>';
    const go = dlg.querySelector('[data-go]');
    const err = dlg.querySelector('.lb-err');
    dlg.querySelector('[data-x]').onclick = () => dlg.close();
    go.onclick = () => {
      go.disabled = true;
      removeRank().then(() => {
        dlg.close();
        state.msg = L.rmOk;
        refresh();
        setTimeout(() => { state.msg = ''; render(); }, 4000);
      }).catch((e) => {
        go.disabled = false;
        err.textContent = e && e.code === 'expired' ? L.expired : L.rmFail;
        err.hidden = false;
      });
    };
    dlg.showModal();
  }

  function openKick(id, name, week) {
    const L = T();
    const dlg = dialog();
    const tp = (k) => L[k].replace('{p}', name);
    dlg.innerHTML = '<div class="dlg-in"><div class="dlg-head"><h3>' + esc(tp('kickTitle')) +
      '</h3></div><p class="lb-p">' + esc(L.kickBody) + '</p><p class="lb-err" hidden></p>' +
      '<div class="dlg-actions"><button type="button" class="ghost" data-x>' +
      esc(L.cancel) + '</button><span class="sp"></span><button type="button" ' +
      'class="primary lb-danger" data-go>' + esc(L.kickGo) + '</button></div></div>';
    const go = dlg.querySelector('[data-go]');
    const err = dlg.querySelector('.lb-err');
    dlg.querySelector('[data-x]').onclick = () => dlg.close();
    go.onclick = () => {
      go.disabled = true;
      (week ? rpc('lb_week_kick', { p_user: id }).then((r) => { if (!r.ok) throw new Error('srv ' + r.status); }) : kickRank(id)).then(() => {
        dlg.close();
        state.msg = tp('kickOk');
        if (week) loadWeek(); else refresh();
        setTimeout(() => { state.msg = ''; render(); }, 4000);
      }).catch((e) => {
        go.disabled = false;
        err.textContent = e && e.code === 'expired' ? L.expired : L.rmFail;
        err.hidden = false;
      });
    };
    dlg.showModal();
  }

  /* ---------- Fenetre : profil d'un joueur ----------
     Seulement ce qui est deja public dans le classement. */
  function openProfile(id) {
    const d = state.data;
    if (!d) return;
    const i = d.rows.findIndex((r) => r.user_id === id);
    const x = i >= 0 ? d.rows[i] : (d.mine && d.mine.user_id === id ? d.mine : null);
    if (!x) return;
    const L = T();
    const u = me();
    const mine = !!(u && u.id === id);
    const pos = i >= 0 ? i + 1 : d.mine.pos;
    const rk = rankOf(x.rank_id);
    const nx = (window.rangsList ? window.rangsList() : [])[rk.id + 1] || null;
    const pts = x.points | 0;
    const ow = d.owners;
    const my = u && !mine ? d.mine || d.rows.find((r) => r.user_id === u.id) : null;
    const gap = my ? pts - (my.points | 0) : 0;
    const pc = nx ? Math.max(2, Math.min(100, Math.round((pts - rk.min) / (nx.min - rk.min) * 100))) : 100;
    const cell = (k, v) => '<div><dt>' + esc(k) + '</dt><dd>' + v + '</dd></div>';
    const dlg = dialog();
    dlg.innerHTML = '<div class="dlg-in lb-pf" style="--rc:' + rk.color + '">' +
      '<div class="lb-pf-art">' + (window.rangsArt ? window.rangsArt(rk.id, rk.color) : '') + '</div>' +
      '<h3 class="lb-pf-who"><span class="lb-name">' + esc(x.pseudo) + '</span>' +
        (ow && ow.ids.indexOf(id) >= 0 ? '<span class="lb-owner">Owner</span>' : '') +
        (mine ? '<small>(' + esc(L.you) + ')</small>' : '') + '</h3>' +
      '<p class="lb-rk"><i></i>' + esc(rk.name) + '</p>' +
      (rk.quote ? '<p class="lb-pf-q">' + rk.quote + '</p>' : '') +
      '<dl class="lb-pf-n">' + cell(L.place, pos ? '#' + pos : '–') + cell(L.points, pts) +
        cell(L.streakT, FLAME + (x.streak | 0) + ' ' + esc(L.days)) +
        cell(L.bonus, '×' + String(window.rangsMult ? window.rangsMult(x.streak | 0) : 1)
          .replace('.', lg() === 'fr' ? ',' : '.')) + '</dl>' +
      '<div class="lb-pf-bar"><i style="width:' + pc + '%"></i></div>' +
      '<p class="lb-pf-l">' + esc(nx ? L.left.replace('{n}', Math.max(0, nx.min - pts))
        .replace('{r}', nx.name) : L.top) + '</p>' +
      (pts < rk.min ? '<p class="lb-pf-k">' + esc(mine ? L.keptMe : L.kept) + '</p>' : '') +
      '<p class="lb-pf-f">' + (my ? esc((gap > 0 ? L.more : gap < 0 ? L.less : L.same)
        .replace('{n}', Math.abs(gap))) + '<br>' : '') +
        esc(L.seen + ago(Date.parse(x.updated_at))) + '</p>' +
      '<button type="button" class="ghost lb-pf-x" data-x>' + esc(L.close) + '</button></div>';
    dlg.querySelector('[data-x]').onclick = () => dlg.close();
    dlg.showModal();
    dlg.scrollTop = 0;
  }

  function onClick(e) {
    const b = e.target.closest('[data-lb]');
    if (!b) return;
    const a = b.getAttribute('data-lb');
    if (a === 'post') openPost();
    else if (a === 'open') openProfile(b.getAttribute('data-id'));
    else if (a === 'reload') refresh();
    else if (a === 'remove') openRemove();
    else if (a === 'kick') openKick(b.getAttribute('data-id'), b.getAttribute('data-name'));
    else if (a === 'wkick') openKick(b.getAttribute('data-id'), b.getAttribute('data-name'), true);
    else if (a === 'wjoin') openWeek();
    else if (a === 'wleave') leaveWeek();
    else if (a === 'wreload') loadWeek();
    else if (a === 'tab') go(b.getAttribute('data-v'));
  }
  function go(v) {
    view = v;
    if (view === 'duo' && !(window.JustDoDuo && window.JustDoDuo.live())) view = 'week';
    wantWeek = view === 'week' && !hasWeek();
    if (wantWeek) { view = 'all'; if (window.JustDoDuo) window.JustDoDuo.sync(false); }
    /* chaque onglet a sa boite neuve : duo.js garde la sienne en memoire */
    const n = document.createElement('div');
    slot.replaceWith(n);
    slot = n;
    paintTabs();
    if (view === 'duo') window.JustDoDuo.show(slot);
    else if (view === 'week') loadWeek();
    else refresh();
  }
  document.addEventListener('justdo:duo', () => {
    if (!root || !root.offsetParent) return;
    if (wantWeek && hasWeek()) go('week');
    else if (view === 'duo' && !window.JustDoDuo.live()) go('week');
    else paintTabs();
  });

  /* Page a part : #board-view (menu lateral + accueil) */
  let bound = false;
  function show() {
    const el = document.getElementById('board-view');
    if (!el) return;
    if (!bound) {
      el.innerHTML = '<div class="focus-sw lb-sw"></div><div></div>';
      root = el;
      slot = el.lastChild;
      el.addEventListener('click', onClick);
      bound = true;
    }
    go(view);
  }
  /* ouvrir un onglet precis (accueil, duo) */
  window.JustDoBoard = { open: (v) => { view = v; window.setView('board'); } };
  window.EXTRA_VIEWS = window.EXTRA_VIEWS || {};
  window.EXTRA_VIEWS.board = {
    el: '#board-view',
    title: () => T().title,
    show: show
  };
})();
