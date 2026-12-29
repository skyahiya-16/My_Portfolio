/* build-animation.js — the director for the Swarmline-inspired construction presentation.
   It runs on the REAL page: elements marked [data-build] are measured with getBoundingClientRect,
   outlined by independent cursors, then revealed. Content stays real, selectable HTML throughout.
   On finish / exit every inline style and state class is removed, so the page is restored exactly. */
(function () {
  'use strict';
  var YP = (window.YP = window.YP || {});
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var EASE = function () { return YP.EASE; }, clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var emit = function (n, d) { document.dispatchEvent(new CustomEvent(n, { detail: d })); };
  var SEEN = 'yahiyaportfolio:built';

  var B = (YP.build = {
    state: 'idle', engine: null, targets: [], cancelled: false, finishing: false,
    speed: 1, sound: false, runPromise: null,

    eligible: function () { return window.innerWidth >= 900; },
    setStatus: function (t) { emit('yp:status', t); },
    setState: function (s) { this.state = s; emit('yp:buildstate', s); },

    /* ---------- public controls ---------- */
    run: function () {
      if (this.runPromise) return this.runPromise;
      var root = document.documentElement;
      if (!this.eligible()) { root.classList.remove('swarm-pending'); return Promise.resolve(); }
      var self = this;
      this.runPromise = this._run().then(function () { self.runPromise = null; });
      return this.runPromise;
    },
    pause: function (msg) {
      if (this.state !== 'running') return;
      this.engine.paused = true; this.setState('paused'); this.setStatus(msg || 'Paused');
    },
    resume: function () {
      if (this.state !== 'paused') return;
      this.engine.paused = false; this.setState('running'); this.setStatus('Building…');
    },
    setSpeed: function (n) { this.speed = n; if (this.engine && !this.finishing) this.engine.speed = n; },
    finish: function () {
      if (!this.engine || this.finishing) return;
      this.finishing = true; this.engine.paused = false; this.engine.boost = 14;
      if (this.state === 'paused') this.setState('running'); this.setStatus('Finishing…');
    },
    exit: function () { /* stop now and restore the page */
      if (!this.engine) return Promise.resolve();
      this.cancelled = true; this.engine.kill(); return this.runPromise || Promise.resolve();
    },
    replay: function () {
      var self = this;
      return Promise.resolve(this.exit()).then(function () { window.scrollTo(0, 0); return self.run(); });
    },

    /* ---------- run ---------- */
    _run: async function () {
      var root = document.documentElement;
      this.cancelled = false; this.finishing = false;
      var eng = (this.engine = new YP.CursorEngine()); eng.speed = this.speed; eng.mount(6);
      root.classList.remove('swarm-pending'); root.classList.add('swarm-building');
      this.targets = $$('[data-build]');
      this.targets.forEach(function (t) { t.classList.remove('is-built', 'is-building'); });
      window.scrollTo(0, 0); this.setState('running'); eng.start();
      try {
        await this.intro(); await this.loop(); if (!this.cancelled) await this.outro();
      } catch (e) { console.error('[swarm] animation error — restoring page', e); }
      finally { this.teardown(); }
    },

    teardown: function () {
      var root = document.documentElement;
      root.classList.remove('swarm-building', 'swarm-pending');
      this.targets.forEach(function (t) {
        t.classList.remove('is-built', 'is-building'); t.style.clipPath = ''; t.style.opacity = ''; t.style.transform = '';
      });
      if (this.engine) { this.engine.kill(); this.engine.unmount(); }
      this.engine = null; this.finishing = false; this.cancelled = false;
      try { sessionStorage.setItem(SEEN, '1'); } catch (e) {}
      this.setState('idle'); this.setStatus('Ready');
    },

    intro: async function () {
      var eng = this.engine, W = innerWidth, H = innerHeight;
      this.setStatus('Opening the canvas…');
      eng.tween(900, function (t) { eng.gridAlpha = t; eng.rulerAlpha = t; });
      var starts = [[-40, H * .2], [W + 40, H * .3], [W * .5, -40], [-40, H * .8], [W + 40, H * .85], [W * .3, H + 40]];
      await Promise.all(eng.cursors.map(function (c, i) {
        c.x = starts[i][0]; c.y = starts[i][1];
        return eng.wait(i * 130).then(function () {
          eng.tween(300, function (t) { c.alpha = t; });
          return c.moveTo(W * (.25 + .09 * i), H * (.3 + .07 * (i % 3)), 900 + i * 60);
        });
      }));
    },

    inView: function (el) {
      var r = el.getBoundingClientRect();
      return r.height > 0 && r.top < innerHeight * .9 && r.bottom > 40;
    },
    markBuilt: function (el) { el.classList.add('is-built'); el.classList.remove('is-building'); el.style.clipPath = el.style.opacity = el.style.transform = ''; },

    /* Walk the page: build what is on screen, then tour to the next screenful. */
    loop: async function () {
      var self = this, eng = this.engine;
      while (!this.cancelled) {
        var pending = this.targets.filter(function (t) { return !t.classList.contains('is-built'); });
        if (!pending.length) break;
        pending = pending.filter(function (t) { /* hidden / zero-size elements (e.g. "load more" cards) need no animation */
          if (t.getBoundingClientRect().height === 0) { self.markBuilt(t); return false; } return true;
        });
        var visible = pending.filter(function (t) {
          return self.inView(t) && !(t.parentElement && t.parentElement.closest('[data-build]:not(.is-built)'));
        });
        if (!visible.length) {
          if (!pending.length) continue;
          if (YP.autoTour.enabled || this.finishing) {
            this.setStatus('Auto-tour: moving on');
            var moved = await YP.autoTour.step();
            if (!moved) pending.forEach(function (t) { self.markBuilt(t); }); /* bottom reached: nothing left to reveal */
          } else { this.setStatus('Auto-tour off — scroll to keep building'); await eng.wait(250); }
          continue;
        }
        var sec = visible[0].closest('[data-build-section]');
        this.setStatus('Building: ' + (sec ? sec.getAttribute('data-label') : 'page'));
        await this.batch(visible);
      }
    },

    batch: async function (items) {
      var self = this, jobs = [], dups = [];
      items.forEach(function (el) {
        var g = el.getAttribute('data-build-group');
        if (g) {
          var master = document.querySelector('[data-build-group="' + g + '"].is-built') || jobs.filter(function (j) { return j.el.getAttribute('data-build-group') === g; }).map(function (j) { return j.el; })[0];
          if (master) { dups.push({ el: el, master: master }); return; }
        }
        jobs.push({ el: el });
      });
      await this.runParallel(jobs, function (c, j) { return self.buildJob(c, j.el); });
      await this.runParallel(dups, function (c, j) { return self.dupJob(c, j.el, j.master); });
    },
    /* Each cursor works through its own queue independently. */
    runParallel: function (list, fn) {
      var cursors = this.engine.cursors, queues = cursors.map(function () { return []; });
      list.forEach(function (j, i) { queues[i % cursors.length].push(j); });
      return Promise.all(queues.map(function (q, i) {
        return q.reduce(function (p, j) { return p.then(function () { return fn(cursors[i], j); }); }, Promise.resolve());
      }));
    },

    buildJob: async function (c, el) {
      var eng = this.engine, type = el.getAttribute('data-build') || 'box', fast = this.finishing, E = EASE();
      var r = el.getBoundingClientRect(), W = innerWidth, H = innerHeight;
      var sel = eng.addSelection(el, c.color);
      eng.tween(200, function (t) { c.alpha = t; });
      await c.moveTo(clamp(r.left + 4, 28, W - 12), clamp(r.top + 4, 28, H - 12), 650 + Math.random() * 500);
      var gx = eng.addGuide('x', function () { return el.getBoundingClientRect().left; }, c.color);
      var gy = eng.addGuide('y', function () { return el.getBoundingClientRect().top; }, c.color);
      eng.tween(300, function (t) { gx.alpha = t; gy.alpha = t; c.cross = t; });
      if (type === 'image') eng.tween(400, function (t) { sel.frame = t; });
      /* drag-draw the selection box */
      await eng.tween(600 + Math.min(500, r.width * .3), function (t) {
        sel.draw = t; var rr = el.getBoundingClientRect();
        c.x = clamp(rr.left + rr.width * t, 28, W - 12); c.y = clamp(rr.top + rr.height * t, 28, H - 12);
      }, E.inOut);
      await Promise.all([eng.tween(220, function (t) { sel.handles = t; }), eng.tween(220, function (t) { sel.measure = t; })]);
      await this.reveal(el, type, c);
      if (type === 'image') eng.tween(300, function (t) { sel.frame = 1 - t; });
      await eng.wait(fast ? 1 : 260);
      eng.tween(260, function (t) { sel.alpha = 1 - t; gx.alpha = gy.alpha = 1 - t; c.cross = 1 - t; });
      await eng.wait(200);
      eng.removeSelection(sel); eng.removeGuide(gx); eng.removeGuide(gy);
    },

    /* Progressive reveal driven by the engine clock (so pause / speed / finish all apply). */
    reveal: async function (el, type, c) {
      var eng = this.engine; el.classList.add('is-building');
      var dur = type === 'text' ? 850 : type === 'image' ? 900 : 600, E = EASE();
      await eng.tween(dur, function (t) {
        if (type === 'text') el.style.clipPath = 'inset(0 ' + ((1 - t) * 100) + '% 0 0)';
        else if (type === 'image') el.style.clipPath = 'inset(' + ((1 - t) * 100) + '% 0 0 0)';
        else { el.style.opacity = t; el.style.transform = 'translateY(' + ((1 - t) * 14) + 'px)'; }
        var rr = el.getBoundingClientRect();
        if (type === 'text') { c.x = clamp(rr.left + rr.width * t, 28, innerWidth - 12); c.y = clamp(rr.top + rr.height * .5, 28, innerHeight - 12); }
      }, E.out);
      this.markBuilt(el); this.tick();
    },

    /* Component duplication: a dashed ghost of an existing card is dragged to the next slot. */
    dupJob: async function (c, el, master) {
      var eng = this.engine, E = EASE(), self = this;
      var mr = master.getBoundingClientRect();
      eng.tween(200, function (t) { c.alpha = t; });
      await c.moveTo(clamp(mr.left + mr.width / 2, 28, innerWidth - 12), clamp(mr.top + 20, 28, innerHeight - 12), 500 + Math.random() * 300);
      var ghost = eng.addGhost(master, el, c.color, 'Duplicate');
      await eng.tween(750, function (t) {
        ghost.p = t; var b = el.getBoundingClientRect(), a = master.getBoundingClientRect();
        c.x = clamp(a.left + (b.left - a.left) * t + 20, 28, innerWidth - 12); c.y = clamp(a.top + (b.top - a.top) * t + 20, 28, innerHeight - 12);
      }, E.inOut);
      $$('[data-build]', el).forEach(function (k) { self.markBuilt(k); }); /* children arrive with their card */
      await this.reveal(el, 'card', c);
      eng.tween(220, function (t) { ghost.alpha = 1 - t; });
      await eng.wait(200); eng.removeGhost(ghost);
    },

    outro: async function () {
      var eng = this.engine; this.setStatus('Revealing the finished portfolio');
      await Promise.all([
        YP.autoTour.scrollTo(0, 1100),
        eng.tween(900, function (t) { eng.gridAlpha = 1 - t; eng.rulerAlpha = 1 - t; eng.cursors.forEach(function (k) { k.alpha = 1 - t; k.cross = 0; }); })
      ]);
      this.setStatus('Done'); await eng.wait(250);
    },

    /* Optional sound — never autoplays; only after the visitor switches Sound ON. */
    tick: function () {
      if (!this.sound) return;
      try {
        var A = window.AudioContext || window.webkitAudioContext; if (!A) return;
        var ctx = this.audio || (this.audio = new A()), o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = 520 + Math.random() * 380; g.gain.setValueAtTime(.04, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + .12); o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + .13);
      } catch (e) {}
    }
  });
})();
