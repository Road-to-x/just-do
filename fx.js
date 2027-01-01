/* Just do - fx.js : halo au toucher, et la recompense quand on fait quelque
   chose (etincelles la ou on a touche, vrais points gagnes qui s'envolent,
   pluie de confettis quand toute la journee est faite). Une seule couche,
   transform et opacity seulement, rien ne tourne au repos. */
(function () {
  'use strict';

  var SEL = 'button, .cell, .chip, .task, .home-app, .nav-item, ' +
    '.fab, a[href]';
  var MAX_MOVE = 10;
  var MAX_TIME = 600;
  var POOL = 3;
  var OPT = { passive: true, capture: true };

  var layer = null;
  var dots = [];
  var next = 0;
  var down = null;
  var rm = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
  /* Taille du halo, identique a anim.css (150 px au doigt, 120 sinon) */
  var coarse = window.matchMedia
    ? window.matchMedia('(pointer: coarse)')
    : null;

  function off() {
    if (rm && rm.matches) return true;
    return document.documentElement.classList.contains('perf-mode');
  }

  function build() {
    if (layer || !document.body) return;
    layer = document.createElement('div');
    layer.id = 'fx-layer';
    layer.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < POOL; i++) {
      var d = document.createElement('span');
      d.className = 'fx-dot';
      dots.push({ el: d, anim: null });
      layer.appendChild(d);
    }
    document.body.appendChild(layer);
  }

  function burst(x, y) {
    build();
    if (!layer) return;
    var d = dots[next];
    next = (next + 1) % POOL;
    if (typeof d.el.animate !== 'function') return;
    if (d.anim) d.anim.cancel();
    var s = coarse && coarse.matches ? 150 : 120;
    var px = x - s / 2;
    var py = y - s / 2;
    var pos = 'translate3d(' + px + 'px,' + py + 'px,0) ';
    d.anim = d.el.animate([
      { opacity: 1, transform: pos + 'scale(.25)' },
      { opacity: 0, transform: pos + 'scale(1.5)' }
    ], {
      duration: 480,
      easing: 'cubic-bezier(.22, 1, .36, 1)'
    });
  }

  function target(el) {
    if (!el || typeof el.closest !== 'function') return null;
    var hit = el.closest(SEL);
    if (!hit) return null;
    if (hit.disabled) return null;
    if (hit.getAttribute('aria-disabled') === 'true') return null;
    /* un seul retour par element : la vague d'app.js suffit sur ceux-la */
    var rip = window.JUSTDO_RIPPLE;
    if (rip && el.closest(rip)) return null;
    return hit;
  }

  function clear() { down = null; }

  function onDown(e) {
    if (off()) { down = null; return; }
    if (e.isPrimary === false) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    /* total relu juste avant : ce que la synchro a ramene n'est pas un gain */
    if (e.target.closest && e.target.closest(DO)) pts = points();
    down = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      t: Date.now(),
      el: e.target
    };
  }

  function onMove(e) {
    if (!down || e.pointerId !== down.id) return;
    var dx = e.clientX - down.x;
    var dy = e.clientY - down.y;
    if (dx * dx + dy * dy > MAX_MOVE * MAX_MOVE) down = null;
  }

  /* ---------- Recompense ---------- */
  var COL = ['#2dd47b', '#ffd86b', '#9aa4ff', '#ff8c42', '#7fe9b0'];
  var last = { x: 0, y: 0, t: 0 };
  var pts = null;
  var DO = '.pl-chk, .pl-now-ok, #e-save, .e-pre, [data-tick]';

  function points() {
    try { return Number(window.rangsStats().points) || 0; } catch (e) { return null; }
  }
  function bit(cls, css, txt, frames, opt) {
    var b = document.createElement('i');
    b.className = cls;
    b.style.cssText = css;
    if (txt) b.textContent = txt;
    layer.appendChild(b);
    opt.fill = 'both';
    var a = b.animate(frames, opt);
    a.onfinish = a.oncancel = function () { if (b.parentNode) b.parentNode.removeChild(b); };
  }
  function at(x, y, more) {
    return 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) ' + more;
  }
  function sparks(x, y) {
    for (var i = 0; i < 10; i++) {
      var g = (i / 10 + Math.random() * .06) * Math.PI * 2;
      var d = 34 + Math.random() * 30;
      bit('fx-bit', 'background:' + COL[i % COL.length], '', [
        { opacity: 1, transform: at(x, y, 'scale(1)') },
        { opacity: 0, transform: at(x + Math.cos(g) * d, y + Math.sin(g) * d, 'scale(.3)') }
      ], { duration: 560 + Math.random() * 160, easing: 'cubic-bezier(.15, .8, .3, 1)' });
    }
  }
  function plus(x, y, n) {
    var tx = Math.min(window.innerWidth - 84, Math.max(12, x - 30));
    var ty = Math.max(70, y - 34);
    bit('fx-pts', '', '+' + n + ' pts', [
      { opacity: 0, transform: at(tx, ty + 14, 'scale(.7)') },
      { opacity: 1, transform: at(tx, ty - 6, 'scale(1.12)'), offset: .22 },
      { opacity: 1, transform: at(tx, ty - 16, 'scale(1)'), offset: .7 },
      { opacity: 0, transform: at(tx, ty - 38, 'scale(1)') }
    ], { duration: 1150, easing: 'cubic-bezier(.2, .9, .3, 1)' });
  }
  /* une action vient d'etre comptee : le gain affiche est le vrai */
  function reward(e) {
    var d = e.detail || {};
    setTimeout(function () {
      var now = points();
      var gain = pts === null || now === null ? 0 : now - pts;
      pts = now;
      /* rien touche a l'instant (minuteur, synchro) ou saisie annulee */
      if (d.kind === 'entry' || Date.now() - last.t > 900 || off()) return;
      build();
      if (!layer || typeof layer.animate !== 'function') return;
      sparks(last.x, last.y);
      if (gain > 0) plus(last.x, last.y, gain);
    }, 0);
  }
  function win() {
    if (off()) return;
    build();
    if (!layer || typeof layer.animate !== 'function') return;
    var w = window.innerWidth, h = window.innerHeight;
    for (var i = 0; i < 34; i++) {
      var x = Math.random() * w, dx = (Math.random() - .5) * 120;
      bit('fx-conf', 'background:' + COL[i % COL.length], '', [
        { opacity: 1, transform: at(x, -20, 'rotate(0deg)') },
        { opacity: 1, transform: at(x + dx * .7, h * .5, 'rotate(' + Math.round(300 * Math.random()) + 'deg)'), offset: .7 },
        { opacity: 0, transform: at(x + dx, h * .74, 'rotate(' + Math.round(600 * Math.random()) + 'deg)') }
      ], { duration: 1300 + Math.random() * 700, delay: Math.random() * 260, easing: 'cubic-bezier(.3, .5, .6, 1)' });
    }
    try { if (navigator.vibrate) navigator.vibrate([14, 50, 24]); } catch (e) { /* */ }
  }
  window.JustDoFx = { win: win };

  function onUp(e) {
    last.x = e.clientX; last.y = e.clientY; last.t = Date.now();
    if (!down || e.pointerId !== down.id) return;
    var d = down;
    down = null;
    if (Date.now() - d.t > MAX_TIME) return;
    if (!target(d.el)) return;
    burst(e.clientX, e.clientY);
  }

  function init() {
    document.addEventListener('pointerdown', onDown, OPT);
    document.addEventListener('pointermove', onMove, OPT);
    document.addEventListener('pointerup', onUp, OPT);
    document.addEventListener('pointercancel', clear, OPT);
    window.addEventListener('scroll', clear, OPT);
    document.addEventListener('justdo:action', reward);
    document.addEventListener('justdo:entry', reward);
    /* points de depart, lus quand le telephone est libre */
    (window.requestIdleCallback || function (f) { setTimeout(f, 1500); })(function () { pts = points(); });
    build();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

/* fin de fx.js */