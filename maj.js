/* ==========================================================================
   Just do - Fenetre des nouveautes
   S'affiche une seule fois par version publiee.
   Fenetre "Rejoins-nous" (Discord) : une seule fois, a la 2e visite,
   jamais pendant la meme visite que les nouveautes.
   Pour annoncer une version : ajoute un bloc en HAUT de NOTES. Un bloc
   avec `need` attend que la condition soit vraie ; sinon, le suivant.
   ========================================================================== */
(function () {
  'use strict';

  var K_SEEN = 'justdo-seen-version';
  var MAX_SHOWN = 1;                     /* un seul message a la fois */

  var NOTES = [
    {
      v: '1.12.0',
      hero: 'duo',
      /* annonce seulement quand le serveur a ouvert l'evenement */
      need: function () { return !!(window.JustDoDuo && window.JustDoDuo.live()); },
      fr: {
        title: 'Le duo est ouvert, et le classement repart de zéro',
        items: [
          ['Duo', 'invite un ami avec un code. Les jours où vous agissez tous ' +
          'les deux, +{n}\u00a0% de points. Mais si l\'un rate sa journée, elle ' +
          'est ratée pour les deux.'],
          ['Classement de la semaine', 'remis à zéro chaque dimanche à minuit. ' +
          'Là depuis hier ? Tu peux quand même finir en tête.'],
          ['Rappels', 'tes tâches à l\'heure, la suite de ta liste, la fin de ' +
          'journée, une citation. Tu coupes ceux que tu ne veux pas dans ' +
          'Paramètres.'],
          ['Plus simple', 'plus de menus à déplier, tout est sous tes yeux.']
        ]
      },
      en: {
        title: 'Duo is open, and the leaderboard starts from zero',
        items: [
          ['Duo', 'invite a friend with a code. On days when you both take ' +
          'action, +{n}% points. But if one of you misses a day, it\'s missed ' +
          'for both.'],
          ['Weekly leaderboard', 'reset every Sunday at midnight. Even if you ' +
          'joined yesterday, you can finish first.'],
          ['Reminders', 'your tasks on time, what\'s next on your list, the end ' +
          'of the day, a quote. Turn off the ones you don\'t want in Settings.'],
          ['Simpler', 'no more menus to unfold, everything is in front of you.']
        ]
      }
    },
    {
      v: '1.10.0',
      hero: 'exam',
      fr: {
        title: 'Un contrôle ? Donne la date, l\'app place tes révisions',
        items: [
          '«\u00a0J\'ai un examen\u00a0» : contrôle, partiel, oral ou bac. Tu donnes la ' +
          'matière et la date, l\'app place tes séances avant le jour J et te ' +
          'dit quoi faire à chacune. Tu en rates une ? Elle est replacée.',
          'Ta journée, en plus clair : ce que tu fais maintenant, ce qu\'il te ' +
          'reste à faire, puis la suite. Le tuto et les réglages sont en bas, ' +
          'dans «\u00a0Réglages du planning\u00a0».',
          'Écris «\u00a0maths demain 17h\u00a0» : la tâche se met au bon jour et à la ' +
          'bonne heure.',
          'Pas envie de t\'y mettre ? Dans Focus, lance juste 5 minutes. Après, ' +
          'tu arrêtes ou tu continues.',
          'Pluie, vagues, forêt, café… : de vrais sons pendant ton focus. Et le ' +
          'mode moine compte combien de fois tu sors de l\'app.',
          'Ton emploi du temps en une minute : glisse ton doigt sur tes heures ' +
          'de cours, c\'est tout.',
          'Et aussi : 21 succès dans Progrès, un compte à rebours sur ' +
          'l\'accueil, et des raccourcis en gardant le doigt sur l\'icône de ' +
          'Just do.'
        ]
      },
      en: {
        title: 'Got a test? Give the date, the app plans your revision',
        items: [
          '"I have an exam": test, final, oral or big exam. Give the subject ' +
          'and the date, the app places your sessions before the day and tells ' +
          'you what to do in each one. Miss one? It gets moved.',
          'Your day, made clearer: what you are doing now, what is left to do, ' +
          'then what comes next. The tutorial and settings are at the bottom, ' +
          'in "Schedule settings".',
          'Type "maths tomorrow 5pm": the task goes to the right day and time.',
          'Not feeling it? In Focus, start just 5 minutes. Then stop or keep ' +
          'going.',
          'Rain, waves, forest, café…: real sounds during your focus. And monk ' +
          'mode counts how many times you leave the app.',
          'Your timetable in a minute: swipe over your class hours, that\'s it.',
          'Also: 21 achievements in Progress, a countdown on the home screen, ' +
          'and shortcuts when you long-press the Just do icon.'
        ]
      }
    }
  ];

  var TX = {
    fr: { kicker: 'Mise à jour', head: 'Nouveautés', ok: 'Compris' },
    en: { kicker: 'Update', head: 'What\'s new', ok: 'Got it' }
  };

  var overlay = null;
  var closing = false;

  function lang() {
    try {
      return localStorage.getItem('justdo-lang') === 'en' ? 'en' : 'fr';
    } catch (e) { return 'fr'; }
  }

  function getSeen() {
    try { return localStorage.getItem(K_SEEN); } catch (e) { return null; }
  }
  function setSeen(v) {
    try { localStorage.setItem(K_SEEN, v); } catch (e) {}
  }
  function hasLang() {
    try { return localStorage.getItem('justdo-lang') !== null; }
    catch (e) { return false; }
  }

  /* Compare deux versions "1.0.3". Renvoie >0 si a est plus recente. */
  function cmp(a, b) {
    var x = String(a).split('.');
    var y = String(b).split('.');
    for (var i = 0; i < 3; i++) {
      var d = (parseInt(x[i], 10) || 0) - (parseInt(y[i], 10) || 0);
      if (d !== 0) return d;
    }
    return 0;
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return {
        '&': '&amp;', '<': '&lt;', '>': '&gt;',
        '"': '&quot;', "'": '&#39;'
      }[c];
    });
  }

  function sectionHtml(note, L, first) {
    var c = note[L];
    var items = c.items.map(function (it) {
      var t = typeof it === 'string' ? esc(it)
        : '<b>' + esc(it[0]) + '</b>' + (L === 'en' ? ': ' : '\u00a0: ') +
          esc(it[1].replace('{n}', boost()));
      return '<li><i class="maj-dot"></i><span>' + t + '</span></li>';
    }).join('');
    return '<div class="maj-sec' + (first ? ' first' : '') + '">' +
      '<div class="maj-ver">' +
      '<span class="maj-v">v' + esc(note.v) + '</span>' +
      '<span class="maj-t">' + esc(c.title) + '</span>' +
      '</div>' +
      '<ul class="maj-list">' + items + '</ul>' +
      '</div>';
  }

  /* Annonce « J'ai un examen » : veille de controle. Il se tient la tete,
     regarde l'heure, puis laisse tomber le front sur sa feuille. */
  function examHero(L) {
    var en = L === 'en';
    var drop = function (x, y, cls) {
      return '<path class="mje-drop ' + cls + '" d="M' + x + ' ' + y +
        'c2.6 3.6 3.4 5 3.4 6.4a3.4 3.4 0 0 1-6.8 0c0-1.4.8-2.8 3.4-6.4z"/>';
    };
    return '<div class="mje" aria-hidden="true"><svg viewBox="0 0 300 146">' +
      '<defs><clipPath id="mje-c"><path d="M0 0H300V105H0z"/></clipPath></defs>' +
      '<path class="mje-floor" d="M28 141H272"/>' +
      /* calendrier : demain */
      '<g class="mje-cal"><rect x="26" y="20" width="50" height="46" rx="7"/>' +
      '<path class="band" d="M26 34V27a7 7 0 0 1 7-7h36a7 7 0 0 1 7 7v7z"/>' +
      '<path d="M38 16v7M64 16v7"/>' +
      '<text class="s" x="51" y="31" text-anchor="middle">' + (en ? 'TEST' : 'ÉVAL') + '</text>' +
      '<text class="b' + (en ? ' en' : '') + '" x="51" y="' + (en ? 54.5 : 56) + '" text-anchor="middle">' +
      (en ? '1 day' : 'J-1') + '</text></g>' +
      /* horloge qui file */
      '<g class="mje-clock"><circle cx="248" cy="42" r="19"/>' +
      '<path class="h" d="M248 42l7 5"/><path class="m" d="M248 42V29"/></g>' +
      /* jambes : le genou qui tremble */
      '<g class="mje-man"><path d="M150 104v12M150 116l-15 6-2 19"/>' +
      '<path class="mje-knee" d="M150 116l15 6 2 19"/></g>' +
      /* bureau */
      '<path class="mje-desk" d="M84 112v29M216 112v29"/>' +
      '<path class="mje-desk top" d="M86 97H214l14 15H72z"/>' +
      '<g class="mje-sheet"><path class="p" d="M131 99h38l7 11h-52z"/>' +
      '<path d="M134 102.5h20M131 106.5h30"/></g>' +
      '<g class="mje-pen"><path d="M190 107l15-5"/></g>' +
      '<g clip-path="url(#mje-c)">' +
      /* pose 1 : la tete dans les mains */
      '<g class="mje-a"><g class="mje-shake"><g class="mje-man">' +
      '<path d="M150 66v40"/><circle cx="150" cy="50" r="16"/>' +
      '<path class="hair" d="M141 36l-4-8M147 34l-1-9M154 34l2-9M160 37l6-7"/>' +
      '<path d="M150 76L113 103L133 45M150 76L187 103L167 45"/></g>' +
      '<g class="mje-face"><circle cx="144" cy="49" r="2.5"/><circle cx="156" cy="49" r="2.5"/>' +
      '<path d="M142.4 58.5q1.900-3.200 3.800 0t3.800 0 3.800 0 3.800 0"/></g></g></g>' +
      '</g>' +
      /* pose 2 : le front sur la feuille */
      '<g class="mje-b"><g class="mje-man"><path d="M138 93L112 89L93 104M162 93L188 89L207 104"/>' +
      '<circle cx="150" cy="89" r="16"/>' +
      '<path class="hair" d="M141 75l-4-8M147 73l-1-9M154 73l2-9M160 76l6-7"/></g></g>' +
      '<path class="mje-hit" d="M119 80l-9-6M124 71l-5-9M181 80l9-6M176 71l5-9"/>' +
      /* ce qui se passe dans sa tete */
      '<g class="mje-head"><path class="mje-knot" d="M136 15c3-11 20-13 25-5s-9 14-16 9 4-15 14-11 9 14-2 14-17-6-11-13"/>' +
      drop(121, 26, 'd1') + drop(181, 24, 'd2') + drop(115, 42, 'd3') + '</g>' +
      '<text class="mje-bang" x="190" y="38">!</text>' +
      '</svg></div>';
  }

  /* Annonce du duo : ils courent, se tapent dans la main (+25 %), puis l'un
     tombe, la flamme s'eteint, et l'autre le releve. Une boucle de 8 s. */
  function duoHero(L) {
    var run = function (x, cls) {
      return '<g transform="translate(' + x + ' 104)"><g class="mjd-bob ' + cls + '">' +
        '<path d="M0 0L4-30"/><circle cx="7" cy="-43" r="12"/>' +
        '<path class="f1" d="M0 0L14 10L11 31M0 0L-6 17L-21 23M3-25L-9-14L-17-23M3-25L13-12L23-20"/>' +
        '<path class="f2" d="M0 0L5 17L-3 34M0 0L9 14L-5 22M3-25L-5-11L6-5M3-25L9-11L-1-6"/></g></g>';
    };
    var clap = '<path d="M106 104L110 74M109 79L96 91L86 83M109 79L131 71L149 47' +
      'M106 104L118 117L110 134M106 104L97 120L83 126"/><circle cx="112" cy="60" r="12"/>';
    var flame = function (cls) {
      return '<path class="' + cls + '" d="M150 4c1.500 6.500 9.500 10 9.500 18.500a9.500 9.500 0 0 1-19 0' +
        'c0-4.500 2.500-7 4.500-9.500.6 2.600 1.600 3.800 3 4.500 0-5 .2-9 2-13.500z"/>';
    };
    var n = '+' + boost() + (L === 'en' ? '%' : '\u00a0%');
    return '<div class="mje mjd" aria-hidden="true"><svg viewBox="0 0 300 146">' +
      '<defs><clipPath id="mjd-c"><path d="M28 0H272V146H28z"/></clipPath></defs>' +
      '<path class="mje-floor" d="M28 141H272"/>' +
      '<g class="mjd-fl"><g class="mjd-beat">' + flame('on') + '</g></g>' +
      '<g class="mjd-off">' + flame('') + '</g>' +
      '<g class="mjd-run"><g clip-path="url(#mjd-c)"><path class="mjd-way" d="M20 141h12M70 141h12M120 141h12' +
      'M170 141h12M220 141h12M270 141h12M320 141h12"/></g>' +
      '<path class="mjd-wind" d="M52 74H68M44 90H64M134 82H148"/>' +
      run(104, 'a') + run(188, 'b') + '</g>' +
      '<g class="mjd-clap"><g class="a">' + clap + '</g>' +
      '<g class="b" transform="matrix(-1 0 0 1 300 0)">' + clap + '</g></g>' +
      '<path class="mjd-hit" d="M138 38l-5-5M162 38l5-5M134 49h-7M166 49h7"/>' +
      '<g class="mjd-pts"><rect x="204" y="14" width="66" height="27" rx="13.500"/>' +
      '<text x="237" y="33" text-anchor="middle">' + n + '</text></g>' +
      '<g class="mjd-fall"><g class="mjd-pull a"><path d="M124 106L134 79M133 84L150 98L168 108M133 84L121 94L126 105' +
      'M124 106L134 121L131 139M124 106L114 122L105 139"/><circle cx="138" cy="66" r="12"/></g>' +
      '<g class="mjd-down b"><path d="M197 134L190 108M191 113L180 113L168 108M191 113L202 122L208 134' +
      'M197 134L182 121L170 139M197 134L179 136L160 139"/><circle cx="187" cy="95" r="12"/></g>' +
      '<path class="mjd-ouch" d="M203 84l6-5M206 94h8M196 76l3-7"/></g>' +
      '</svg></div>';
  }
  function boost() {
    return (window.JustDoDuo && window.JustDoDuo.boost()) || 25;
  }

  /* La fenetre reste tant que « Compris » n'est pas touche : un clic a
     cote ou Echap ne la ferment pas. */
  function onKey(e) {
    if (e.key === 'Escape') e.preventDefault();
  }

  function close() {
    if (!overlay || closing) return;
    closing = true;
    document.removeEventListener('keydown', onKey);
    overlay.classList.remove('show');
    var ov = overlay;
    setTimeout(function () {
      if (ov.parentNode) ov.parentNode.removeChild(ov);
      if (overlay === ov) overlay = null;
      closing = false;
    }, 350);
  }

  function show(list) {
    if (overlay || !list.length) return;
    var L = lang();
    var tx = TX[L];
    var body = list.map(function (n, i) {
      return sectionHtml(n, L, i === 0);
    }).join('');

    overlay = document.createElement('div');
    overlay.id = 'maj-ov';
    overlay.className = 'maj-ov';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'maj-title');
    var hero = list[0].hero === 'exam' ? examHero(L) :
      list[0].hero === 'duo' ? duoHero(L) :
      '<div class="maj-ico">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="9"/>' +
      '<path d="M12 16V8M8.5 11.5L12 8l3.5 3.5"/>' +
      '</svg>' +
      '</div>';
    overlay.innerHTML =
      '<div class="maj-card' + (list[0].hero ? ' has-hero' : '') + '">' +
      hero +
      '<div class="maj-kicker">' + esc(tx.kicker) + '</div>' +
      '<h3 id="maj-title" class="maj-title">' + esc(tx.head) +
      ' · v' + esc(list[0].v) + '</h3>' +
      '<div class="maj-body">' + body + '</div>' +
      '<button type="button" class="primary maj-ok" id="maj-ok">' +
      esc(tx.ok) + '</button>' +
      '</div>';

    document.body.appendChild(overlay);

    var ok = overlay.querySelector('#maj-ok');
    /* vue seulement quand elle a ete lue : si la page se recharge avant
       (synchro du compte), elle revient au lancement suivant */
    ok.addEventListener('click', function () {
      if (seenOnClose) setSeen(seenOnClose);
      seenOnClose = null;
      close();
    });
    document.addEventListener('keydown', onKey);

    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        if (overlay) overlay.classList.add('show');
        try { ok.focus({ preventScroll: true }); } catch (e) {}
      });
    });
  }

  var seenOnClose = null;

  function canShow() {
    /* synchro du compte en cours : elle peut recharger la page */
    if (window.JustDoSyncPending) return false;
    var app = document.getElementById('app');
    if (!app || app.classList.contains('hidden')) return false;
    var ls = document.getElementById('lang-screen');
    if (ls && !ls.classList.contains('hidden')) return false;
    if (document.querySelector('dialog[open]')) return false;
    if (document.getElementById('voeu-ov')) return false;
    if (document.getElementById('dp-ov')) return false;
    return true;
  }

  function pendingList(seen) {
    return NOTES.filter(function (n) {
      return cmp(n.v, seen) > 0 && (!n.need || n.need());
    }).slice(0, MAX_SHOWN);
  }

  function waitThenShow(list, latest) {
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      if (canShow()) {
        clearInterval(timer);
        seenOnClose = latest;
        show(list);
      } else if (tries >= 40) {
        clearInterval(timer);
      }
    }, 1000);
  }

  function start() {
    if (!NOTES.length) return;
    var latest = NOTES[0].v;
    var seen = getSeen();

    /* Premier lancement : on note la version sans rien afficher. */
    if (seen === null && !hasLang()) {
      setSeen(latest);
      return;
    }
    /* Utilisateur existant qui n'a jamais vu cette fenetre. */
    if (seen === null) seen = '1.0.1';

    var go = function () {
      var list = pendingList(seen);
      if (!list.length) { maybeDiscord(); return; }
      waitThenShow(list, list[0].v);
    };
    /* la reponse du serveur arrive quelques secondes apres l'ouverture */
    var top = NOTES[0];
    if (!top.need || top.need() || cmp(top.v, seen) <= 0) { go(); return; }
    var n = 0;
    var timer = setInterval(function () {
      if (top.need() || ++n >= 16) { clearInterval(timer); go(); }
    }, 500);
  }

  /* ---------- Rejoins-nous (Discord) ---------- */
  var K_DC = 'justdo-discord-seen';
  var DC = {
    fr: {
      kicker: 'Communauté', title: 'Tu n\'es pas seul à te discipliner',
      text: 'Des centaines d\'élèves ambitieux partagent leurs routines, ' +
        'leurs plannings et se motivent chaque jour sur le Discord Just do.',
      go: 'Rejoindre le Discord', later: 'Plus tard'
    },
    en: {
      kicker: 'Community', title: 'You are not alone in this',
      text: 'Hundreds of ambitious students share their routines and ' +
        'schedules and push each other every day on the Just do Discord.',
      go: 'Join the Discord', later: 'Later'
    }
  };

  function visitCount() {
    try {
      var v = JSON.parse(localStorage.getItem('justdo-visits') || 'null');
      return v && typeof v.count === 'number' ? v.count : 0;
    } catch (e) { return 0; }
  }

  function maybeDiscord() {
    try { if (localStorage.getItem(K_DC)) return; } catch (e) { return; }
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      /* app.js compte les visites au demarrage : on attend l'app */
      if (canShow() && !overlay) {
        clearInterval(timer);
        if (visitCount() < 2) return;
        try { localStorage.setItem(K_DC, String(Date.now())); } catch (e) {}
        showDiscord();
      } else if (tries >= 20) {
        clearInterval(timer);
      }
    }, 1500);
  }

  function showDiscord() {
    if (overlay) return;
    var L = lang();
    var tx = DC[L];
    var url = window.JUSTDO_DISCORD_URL || 'https://discord.gg/Gderw6Pk76';
    overlay = document.createElement('div');
    overlay.id = 'maj-ov';
    overlay.className = 'maj-ov maj-dc';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'maj-title');
    overlay.innerHTML =
      '<div class="maj-card">' +
      '<div class="maj-ico">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M8 17c-2.5-.6-4-1.6-4-1.6.2-3.8 1.3-7 2.6-9.1C8 5.6 9.5 5 ' +
      '9.5 5l.5 1.2h4l.5-1.2s1.5.6 2.9 1.3c1.3 2.1 2.4 5.3 2.6 9.1 0 0-1.5 ' +
      '1-4 1.6l-1-1.8"/><path d="M9 16.2c1.9.6 4.1.6 6 0"/>' +
      '<circle cx="9.5" cy="12" r="1.2"/><circle cx="14.5" cy="12" r="1.2"/>' +
      '</svg></div>' +
      '<div class="maj-kicker">' + esc(tx.kicker) + '</div>' +
      '<h3 id="maj-title" class="maj-title">' + esc(tx.title) + '</h3>' +
      '<p class="maj-dc-text">' + esc(tx.text) + '</p>' +
      '<button type="button" class="primary maj-ok" id="maj-ok">' +
      esc(tx.go) + '</button>' +
      '<button type="button" class="ghost maj-later" id="maj-later">' +
      esc(tx.later) + '</button>' +
      '</div>';
    document.body.appendChild(overlay);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) close();
    });
    var ok = overlay.querySelector('#maj-ok');
    ok.addEventListener('click', function () {
      window.open(url, '_blank', 'noopener');
      close();
    });
    overlay.querySelector('#maj-later').addEventListener('click', close);
    document.addEventListener('keydown', onKey);
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        if (overlay) overlay.classList.add('show');
        try { ok.focus({ preventScroll: true }); } catch (e) {}
      });
    });
  }

  /* Pour tester dans la console : majShow() */
  window.majShow = function () {
    show(NOTES.slice(0, MAX_SHOWN));
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
