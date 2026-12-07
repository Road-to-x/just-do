/* ==========================================================================
   Just do - Fenetre des nouveautes (v1.1.0)
   S'affiche une seule fois par version publiee.
   Pour annoncer une version : ajoute un bloc en HAUT de NOTES.
   ========================================================================== */
(function () {
  'use strict';

  var K_SEEN = 'justdo-seen-version';
  var MAX_SHOWN = 3;

  var NOTES = [
    {
      v: '1.1.0',
      fr: {
        title: 'Accueil, planning et fluidité',
        items: [
          'Nouvel écran d\'accueil : toutes tes applications au même ' +
          'endroit.',
          'Planifier la discipline refaite : l\'app te propose des ' +
          'plages de concentration selon ton rythme, et c\'est toi ' +
          'qui écris tes tâches.',
          'Ta semaine type se répète chaque semaine. Tu peux modifier ' +
          'une plage, ou la retirer pour une seule journée.',
          'Les journées s\'affichent en pile de cartes que tu fais ' +
          'glisser.',
          'Animations plus fluides et retour visuel au toucher.',
          'Sur mobile : glisser pour changer de page, et barre du ' +
          'haut qui se masque quand tu défiles.',
          'Mode Performance respecté par tous les nouveaux effets.'
        ]
      },
      en: {
        title: 'Home, planning and smoothness',
        items: [
          'New home screen: all your apps in one place.',
          'Plan Discipline rebuilt: the app suggests focus blocks ' +
          'that fit your rhythm, and you write your own tasks.',
          'Your typical week repeats every week. You can edit a ' +
          'block, or remove it for a single day.',
          'Days are shown as a stack of cards you can swipe.',
          'Smoother animations and visual feedback when you touch.',
          'On mobile: swipe to change page, and the top bar hides ' +
          'when you scroll.',
          'Performance Mode is respected by every new effect.'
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
      return '<li><i class="maj-dot"></i><span>' + esc(it) +
        '</span></li>';
    }).join('');
    return '<div class="maj-sec' + (first ? ' first' : '') + '">' +
      '<div class="maj-ver">' +
      '<span class="maj-v">v' + esc(note.v) + '</span>' +
      '<span class="maj-t">' + esc(c.title) + '</span>' +
      '</div>' +
      '<ul class="maj-list">' + items + '</ul>' +
      '</div>';
  }

  function onKey(e) {
    if (e.key === 'Escape') close();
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
    overlay.innerHTML =
      '<div class="maj-card">' +
      '<div class="maj-ico">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="9"/>' +
      '<path d="M12 16V8M8.5 11.5L12 8l3.5 3.5"/>' +
      '</svg>' +
      '</div>' +
      '<div class="maj-kicker">' + esc(tx.kicker) + '</div>' +
      '<h3 id="maj-title" class="maj-title">' + esc(tx.head) +
      ' · v' + esc(list[0].v) + '</h3>' +
      '<div class="maj-body">' + body + '</div>' +
      '<button type="button" class="primary maj-ok" id="maj-ok">' +
      esc(tx.ok) + '</button>' +
      '</div>';

    document.body.appendChild(overlay);

    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) close();
    });
    var ok = overlay.querySelector('#maj-ok');
    ok.addEventListener('click', close);
    document.addEventListener('keydown', onKey);

    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        if (overlay) overlay.classList.add('show');
        try { ok.focus({ preventScroll: true }); } catch (e) {}
      });
    });
  }

  function canShow() {
    var app = document.getElementById('app');
    if (!app || app.classList.contains('hidden')) return false;
    var ls = document.getElementById('lang-screen');
    if (ls && !ls.classList.contains('hidden')) return false;
    if (document.querySelector('dialog[open]')) return false;
    return true;
  }

  function pendingList(seen) {
    return NOTES.filter(function (n) {
      return cmp(n.v, seen) > 0;
    }).slice(0, MAX_SHOWN);
  }

  function waitThenShow(list, latest) {
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      if (canShow()) {
        clearInterval(timer);
        setSeen(latest);
        show(list);
      } else if (tries >= 15) {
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

    var list = pendingList(seen);
    if (!list.length) return;
    waitThenShow(list, latest);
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
/* Marqueur de build (rien d'affiché) */
window.__justdoBuild = 'optim-v1.1.0-fond';
