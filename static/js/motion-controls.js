/* motion-controls.js — header Motion button + floating, draggable, keyboard-accessible toolbar. */
(function () {
  'use strict';
  var YP = (window.YP = window.YP || {});
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var desktop = function () { return window.innerWidth >= 900; };

  function btn(label, id, title) {
    var b = document.createElement('button'); b.type = 'button'; b.id = 'mc-' + id; b.textContent = label;
    if (title) b.title = title; return b;
  }

  function build() {
    var bar = document.createElement('div'); bar.className = 'mc'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Motion controls');
    var top = document.createElement('div'); top.className = 'mc__bar';
    var grip = document.createElement('button'); grip.type = 'button'; grip.className = 'mc__grip'; grip.textContent = '⋮⋮';
    grip.setAttribute('aria-label', 'Move toolbar. Drag, or use the arrow keys.'); grip.title = 'Drag to move';
    var status = document.createElement('span'); status.className = 'mc__status'; status.id = 'mc-status'; status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite'); status.textContent = 'Ready';
    top.appendChild(grip); top.appendChild(status);

    var r1 = document.createElement('div'); r1.className = 'mc__row';
    var b = {
      motion: btn('Motion ON', 'motion', 'Turn the build animation on or off'),
      tour: btn('Auto-tour ON', 'tour', 'Automatically scroll through the sections'),
      pause: btn('Pause', 'pause', 'Pause or resume'),
      s1: btn('1x', 's1'), s2: btn('2x', 's2'), s3: btn('3x', 's3')
    };
    [b.motion, b.tour, b.pause, b.s1, b.s2, b.s3].forEach(function (x) { r1.appendChild(x); });
    var r2 = document.createElement('div'); r2.className = 'mc__row';
    var c = { finish: btn('Finish', 'finish', 'Jump to the finished portfolio'), replay: btn('Replay', 'replay'), sound: btn('Sound OFF', 'sound', 'Sound is off by default and never autoplays'), exit: btn('Exit', 'exit', 'Stop the animation and restore the page'), hide: btn('Hide', 'hide', 'Hide toolbar') };
    [c.finish, c.replay, c.sound, c.exit, c.hide].forEach(function (x) { r2.appendChild(x); });
    bar.appendChild(top); bar.appendChild(r1); bar.appendChild(r2);

    var tab = document.createElement('button'); tab.type = 'button'; tab.className = 'mc__tab'; tab.hidden = true;
    tab.textContent = 'Motion controls'; tab.setAttribute('aria-expanded', 'false');
    document.body.appendChild(bar); document.body.appendChild(tab);
    return { bar: bar, grip: grip, status: status, b: b, c: c, tab: tab };
  }

  function init() {
    window.YPReady = true;
    var ui = build(), B = YP.build, T = YP.autoTour;
    var all = Object.keys(ui.b).map(function (k) { return ui.b[k]; }).concat(Object.keys(ui.c).map(function (k) { return ui.c[k]; }));
    var press = function (el, on) { el.setAttribute('aria-pressed', String(on)); };

    function sync() {
      var running = B.state !== 'idle', on = YP.motion.on;
      ui.b.motion.textContent = 'Motion ' + (on ? 'ON' : 'OFF'); press(ui.b.motion, on);
      ui.b.tour.textContent = 'Auto-tour ' + (T.enabled ? 'ON' : 'OFF'); press(ui.b.tour, T.enabled);
      ui.b.pause.textContent = B.state === 'paused' ? 'Resume' : 'Pause'; ui.b.pause.disabled = !running;
      [1, 2, 3].forEach(function (n) { press(ui.b['s' + n], B.speed === n); });
      ui.c.finish.disabled = !running; ui.c.exit.disabled = !running;
      ui.c.sound.textContent = 'Sound ' + (B.sound ? 'ON' : 'OFF'); press(ui.c.sound, B.sound);
    }
    document.addEventListener('yp:buildstate', sync); document.addEventListener('yp:motion', sync);
    document.addEventListener('yp:status', function (e) { ui.status.textContent = e.detail; });

    function start() {
      if (!desktop()) { YP.initReveals(); return; }
      B.run();
    }
    function setMotion(on) {
      YP.motion.set(on);
      if (on) { if (B.state === 'idle') { start(); } }
      else { B.exit(); }
      sync();
    }
    ui.b.motion.addEventListener('click', function () { setMotion(!YP.motion.on); });
    var header = $('#motion-toggle'); if (header) header.addEventListener('click', function () { setMotion(!YP.motion.on); });
    ui.b.tour.addEventListener('click', function () { T.enabled = !T.enabled; sync(); });
    ui.b.pause.addEventListener('click', function () { B.state === 'paused' ? B.resume() : B.pause('Paused'); });
    [1, 2, 3].forEach(function (n) { ui.b['s' + n].addEventListener('click', function () { B.setSpeed(n); sync(); }); });
    ui.c.finish.addEventListener('click', function () { B.finish(); });
    ui.c.replay.addEventListener('click', function () { if (!YP.motion.on) YP.motion.set(true); B.replay(); sync(); });
    ui.c.sound.addEventListener('click', function () { B.sound = !B.sound; sync(); if (B.sound) B.tick(); });
    ui.c.exit.addEventListener('click', function () { B.exit(); });
    ui.c.hide.addEventListener('click', function () { ui.bar.hidden = true; ui.tab.hidden = false; ui.tab.setAttribute('aria-expanded', 'false'); ui.tab.focus(); });
    ui.tab.addEventListener('click', function () { ui.bar.hidden = false; ui.tab.hidden = true; ui.b.motion.focus(); });

    /* Roving arrow-key navigation inside the toolbar */
    ui.bar.addEventListener('keydown', function (e) {
      if (e.target === ui.grip) return;
      var items = all.filter(function (x) { return !x.disabled; }), i = items.indexOf(document.activeElement);
      if (i < 0) return;
      if (e.key === 'ArrowRight') { items[(i + 1) % items.length].focus(); e.preventDefault(); }
      if (e.key === 'ArrowLeft') { items[(i - 1 + items.length) % items.length].focus(); e.preventDefault(); }
    });

    /* Drag (pointer) + keyboard (arrows) */
    var drag = null;
    function place(x, y) {
      var r = ui.bar.getBoundingClientRect();
      ui.bar.style.left = YP.clamp(x, 8, innerWidth - r.width - 8) + 'px'; ui.bar.style.top = YP.clamp(y, 8, innerHeight - r.height - 8) + 'px';
      ui.bar.style.right = 'auto'; ui.bar.style.bottom = 'auto';
    }
    ui.grip.addEventListener('pointerdown', function (e) {
      var r = ui.bar.getBoundingClientRect(); drag = { dx: e.clientX - r.left, dy: e.clientY - r.top }; ui.grip.setPointerCapture(e.pointerId);
    });
    ui.grip.addEventListener('pointermove', function (e) { if (drag) place(e.clientX - drag.dx, e.clientY - drag.dy); });
    ['pointerup', 'pointercancel'].forEach(function (ev) { ui.grip.addEventListener(ev, function () { drag = null; }); });
    ui.grip.addEventListener('keydown', function (e) {
      var step = 16, r = ui.bar.getBoundingClientRect(), d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (d) { place(r.left + d[0], r.top + d[1]); e.preventDefault(); }
    });

    /* Resize safety: below 900px the animation is disabled and the page is restored. */
    window.addEventListener('resize', function () { if (!desktop() && B.state !== 'idle') B.exit(); });

    sync();
    /* Autoplay once per session when Motion is ON (the head script already set swarm-pending). */
    if (document.documentElement.classList.contains('swarm-pending') && YP.motion.on && !YP.motion.reduced()) B.run();
    else { document.documentElement.classList.remove('swarm-pending'); if (YP.motion.on) YP.initReveals(); }
  }

  document.addEventListener('yp:ready', init);
})();
