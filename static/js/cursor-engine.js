/* cursor-engine.js — Canvas overlay: multiple independent cursors + construction primitives
   (selection boxes with handles, measurements, alignment guides, rulers, duplication ghosts).
   Everything runs on one engine clock so pause / speed / finish apply uniformly.
   Original implementation; the Swarmline repository was used as a conceptual reference only. */
(function () {
  'use strict';
  var YP = (window.YP = window.YP || {});

  var PALETTE = [
    ['#e32b3c', 'Designer'], ['#3da9fc', 'Developer'], ['#f6c945', 'Copywriter'],
    ['#43d39e', 'Layout'], ['#b58cff', 'Motion'], ['#ff8a3d', 'QA']
  ];
  var EASE = {
    out: function (t) { return 1 - Math.pow(1 - t, 3); },
    inOut: function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    lin: function (t) { return t; }
  };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

  /* ---------------- Cursor ---------------- */
  function Cursor(engine, i) {
    this.engine = engine; this.i = i;
    this.color = PALETTE[i % PALETTE.length][0]; this.name = PALETTE[i % PALETTE.length][1];
    this.pattern = ['bezier', 'arc', 'zigzag'][i % 3];
    this.x = -60; this.y = -60; this.alpha = 0; this.cross = 0; this.drag = 0;
  }
  /* Move along a cubic bezier whose shape depends on this cursor's pattern. */
  Cursor.prototype.moveTo = function (x, y, dur, ease) {
    var c = this, sx = c.x, sy = c.y, dx = x - sx, dy = y - sy, len = Math.hypot(dx, dy) || 1;
    var nx = -dy / len, ny = dx / len, side = c.i % 2 ? 1 : -1, b = len * .22 * side;
    var b1 = b, b2 = c.pattern === 'zigzag' ? -b : c.pattern === 'arc' ? b : b * .25;
    return this.engine.tween(dur, function (t) {
      var u = 1 - t, p1x = sx + dx * .33 + nx * b1, p1y = sy + dy * .33 + ny * b1, p2x = sx + dx * .66 + nx * b2, p2y = sy + dy * .66 + ny * b2;
      c.x = u * u * u * sx + 3 * u * u * t * p1x + 3 * u * t * t * p2x + t * t * t * x;
      c.y = u * u * u * sy + 3 * u * u * t * p1y + 3 * u * t * t * p2y + t * t * t * y;
    }, ease || EASE.inOut);
  };
  Cursor.prototype.draw = function (ctx, clock) {
    if (this.alpha <= .01) return;
    var x = this.x + Math.sin(clock / 420 + this.i) * 1.2, y = this.y + Math.cos(clock / 510 + this.i) * 1.2;
    ctx.save(); ctx.globalAlpha = this.alpha;
    if (this.cross > .01) { /* crosshair */
      ctx.globalAlpha = this.alpha * this.cross * .35; ctx.strokeStyle = this.color; ctx.lineWidth = 1; ctx.setLineDash([4, 5]);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(innerWidth, y); ctx.moveTo(x, 0); ctx.lineTo(x, innerHeight); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = this.alpha;
    }
    ctx.translate(x, y);
    ctx.fillStyle = this.color; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 17); ctx.lineTo(4.6, 13); ctx.lineTo(8, 20.5); ctx.lineTo(10.6, 19.4); ctx.lineTo(7.4, 12); ctx.lineTo(13, 12); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.font = '700 11px Manrope, system-ui, sans-serif';
    var w = ctx.measureText(this.name).width + 14;
    ctx.fillStyle = this.color; roundRect(ctx, 14, 20, w, 18, 9); ctx.fill();
    ctx.fillStyle = '#0b0b0b'; ctx.textBaseline = 'middle'; ctx.fillText(this.name, 21, 29.5);
    ctx.restore();
  };

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  /* ---------------- Engine ---------------- */
  function Engine() {
    this.canvas = null; this.ctx = null; this.cursors = []; this.tweens = [];
    this.selections = []; this.guides = []; this.ghosts = [];
    this.speed = 1; this.boost = 1; this.paused = false; this.dead = false; this.running = false;
    this.clock = 0; this.last = 0; this.gridAlpha = 0; this.rulerAlpha = 0;
    this._loop = this._loop.bind(this); this._resize = this._resize.bind(this);
  }
  Engine.prototype.mount = function (count) {
    if (this.canvas) return;
    var c = document.createElement('canvas'); c.className = 'swarm-canvas'; c.setAttribute('aria-hidden', 'true');
    document.body.appendChild(c); this.canvas = c; this.ctx = c.getContext('2d');
    this._resize(); window.addEventListener('resize', this._resize);
    this.cursors = []; for (var i = 0; i < (count || 6); i++) this.cursors.push(new Cursor(this, i));
  };
  Engine.prototype.unmount = function () {
    this.running = false; window.removeEventListener('resize', this._resize);
    if (this.canvas && this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
    this.canvas = this.ctx = null; this.cursors = []; this.selections = []; this.guides = []; this.ghosts = [];
  };
  Engine.prototype._resize = function () {
    var d = Math.min(window.devicePixelRatio || 1, 2); this.dpr = d;
    this.canvas.width = innerWidth * d; this.canvas.height = innerHeight * d;
  };
  Engine.prototype.start = function () { if (this.running) return; this.running = true; this.dead = false; this.last = performance.now(); requestAnimationFrame(this._loop); };
  Engine.prototype._loop = function (now) {
    if (!this.running) return;
    var dt = Math.min(now - this.last, 50); this.last = now;
    var eff = this.paused ? 0 : dt * this.speed * this.boost;
    this.clock += eff;
    var list = this.tweens.slice();
    for (var i = 0; i < list.length; i++) {
      var tw = list[i]; tw.t += eff; var p = clamp(tw.t / tw.dur, 0, 1);
      tw.fn(tw.ease(p));
      if (p >= 1) { this.tweens.splice(this.tweens.indexOf(tw), 1); tw.res(); }
    }
    this.draw(); requestAnimationFrame(this._loop);
  };
  /* Everything async goes through tween(): it respects pause, speed and finish. */
  Engine.prototype.tween = function (dur, fn, ease) {
    var self = this;
    if (this.dead || dur <= 0) { try { fn(1); } catch (e) {} return Promise.resolve(); }
    return new Promise(function (res) { self.tweens.push({ t: 0, dur: dur, fn: fn, ease: ease || EASE.out, res: res }); });
  };
  Engine.prototype.wait = function (ms) { return this.tween(ms, function () {}, EASE.lin); };
  /* Abort: resolve everything immediately so awaiting code unwinds. */
  Engine.prototype.kill = function () {
    this.dead = true; var l = this.tweens.splice(0); l.forEach(function (t) { try { t.fn(1); } catch (e) {} t.res(); });
  };

  /* --- primitives --- */
  Engine.prototype.addSelection = function (el, color, label) {
    var s = { el: el, color: color, label: label || '', draw: 0, handles: 0, measure: 0, frame: 0, alpha: 1 };
    this.selections.push(s); return s;
  };
  Engine.prototype.removeSelection = function (s) { var i = this.selections.indexOf(s); if (i > -1) this.selections.splice(i, 1); };
  Engine.prototype.addGuide = function (axis, fn, color) { var g = { axis: axis, fn: fn, color: color, alpha: 0 }; this.guides.push(g); return g; };
  Engine.prototype.removeGuide = function (g) { var i = this.guides.indexOf(g); if (i > -1) this.guides.splice(i, 1); };
  Engine.prototype.addGhost = function (src, dst, color, label) { var g = { src: src, dst: dst, color: color, label: label, p: 0, alpha: 1 }; this.ghosts.push(g); return g; };
  Engine.prototype.removeGhost = function (g) { var i = this.ghosts.indexOf(g); if (i > -1) this.ghosts.splice(i, 1); };

  /* --- drawing --- */
  Engine.prototype.draw = function () {
    var ctx = this.ctx, d = this.dpr; if (!ctx) return;
    ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, innerWidth, innerHeight);
    if (this.gridAlpha > .01) this._grid(ctx);
    this.guides.forEach(function (g) { this._guide(ctx, g); }, this);
    this.ghosts.forEach(function (g) { this._ghost(ctx, g); }, this);
    this.selections.forEach(function (s) { this._selection(ctx, s); }, this);
    if (this.rulerAlpha > .01) this._rulers(ctx);
    for (var i = 0; i < this.cursors.length; i++) this.cursors[i].draw(ctx, this.clock);
  };
  Engine.prototype._grid = function (ctx) {
    ctx.save(); ctx.globalAlpha = this.gridAlpha * .5; ctx.fillStyle = 'rgba(242,239,235,.35)';
    for (var x = 0; x < innerWidth; x += 48) for (var y = 0; y < innerHeight; y += 48) ctx.fillRect(x - 1, y - 1, 2, 2);
    ctx.restore();
  };
  Engine.prototype._rulers = function (ctx) {
    var a = this.rulerAlpha, T = 18; ctx.save(); ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(9,9,9,.82)'; ctx.fillRect(0, 0, innerWidth, T); ctx.fillRect(0, 0, T, innerHeight);
    ctx.strokeStyle = 'rgba(242,239,235,.4)'; ctx.fillStyle = 'rgba(242,239,235,.6)'; ctx.font = '9px Manrope, sans-serif'; ctx.lineWidth = 1; ctx.textBaseline = 'top';
    ctx.beginPath();
    for (var x = T; x < innerWidth; x += 20) { var big = Math.round(x - T) % 100 === 0; ctx.moveTo(x + .5, T); ctx.lineTo(x + .5, T - (big ? 9 : 4)); if (big) ctx.fillText(String(x - T), x + 3, 2); }
    var off = scrollY % 20;
    for (var y = T - off; y < innerHeight; y += 20) { if (y < T) continue; var page = Math.round(y - T + scrollY); var bigY = page % 100 === 0; ctx.moveTo(T, y + .5); ctx.lineTo(T - (bigY ? 9 : 4), y + .5); if (bigY) { ctx.save(); ctx.translate(2, y + 3); ctx.fillText(String(page), 0, 0); ctx.restore(); } }
    ctx.stroke();
    this.selections.forEach(function (s) { /* highlight the selected element's extent on each ruler */
      var r = s.el.getBoundingClientRect(); ctx.fillStyle = s.color; ctx.globalAlpha = a * .8 * s.alpha;
      ctx.fillRect(clamp(r.left, T, innerWidth), 0, clamp(r.width, 0, innerWidth), 3); ctx.fillRect(0, clamp(r.top, T, innerHeight), 3, clamp(r.height, 0, innerHeight));
    });
    ctx.restore();
  };
  Engine.prototype._guide = function (ctx, g) {
    if (g.alpha <= .01) return; var v = g.fn();
    ctx.save(); ctx.globalAlpha = g.alpha * .8; ctx.strokeStyle = g.color; ctx.lineWidth = 1; ctx.setLineDash([6, 4]); ctx.beginPath();
    if (g.axis === 'x') { ctx.moveTo(v + .5, 0); ctx.lineTo(v + .5, innerHeight); } else { ctx.moveTo(0, v + .5); ctx.lineTo(innerWidth, v + .5); }
    ctx.stroke(); ctx.setLineDash([]); ctx.font = '700 10px Manrope, sans-serif'; ctx.fillStyle = g.color; ctx.textBaseline = 'top';
    ctx.fillText(Math.round(g.axis === 'x' ? v : v + scrollY) + 'px', g.axis === 'x' ? v + 4 : 24, g.axis === 'x' ? 22 : v + 3);
    ctx.restore();
  };
  Engine.prototype._selection = function (ctx, s) {
    var r = s.el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return;
    var x = r.left, y = r.top, w = r.width, h = r.height, p = s.draw;
    ctx.save(); ctx.globalAlpha = s.alpha; ctx.lineWidth = 1.5; ctx.strokeStyle = s.color;
    ctx.fillStyle = s.color; ctx.globalAlpha = s.alpha * .07 * p; ctx.fillRect(x, y, w * p, h * p); ctx.globalAlpha = s.alpha;
    ctx.strokeRect(x + .5, y + .5, w * p, h * p);
    if (s.frame > .01) { /* empty image frame: X placeholder */
      ctx.globalAlpha = s.alpha * s.frame * .5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y + h); ctx.moveTo(x + w, y); ctx.lineTo(x, y + h); ctx.stroke(); ctx.globalAlpha = s.alpha;
    }
    if (s.handles > .01) {
      ctx.globalAlpha = s.alpha * s.handles; var hs = 7;
      [[x, y], [x + w / 2, y], [x + w, y], [x, y + h / 2], [x + w, y + h / 2], [x, y + h], [x + w / 2, y + h], [x + w, y + h]].forEach(function (pt) {
        ctx.fillStyle = '#fff'; ctx.fillRect(pt[0] - hs / 2, pt[1] - hs / 2, hs, hs); ctx.strokeRect(pt[0] - hs / 2 + .5, pt[1] - hs / 2 + .5, hs - 1, hs - 1);
      });
    }
    if (s.measure > .01) { /* dimension lines + size pill */
      ctx.globalAlpha = s.alpha * s.measure; ctx.fillStyle = s.color; ctx.font = '700 10px Manrope, sans-serif'; ctx.textBaseline = 'middle';
      var txt = Math.round(w) + ' × ' + Math.round(h), tw = ctx.measureText(txt).width + 12, py = y + h + 14;
      ctx.beginPath(); ctx.moveTo(x, y + h + 8); ctx.lineTo(x + w, y + h + 8); ctx.moveTo(x, y + h + 4); ctx.lineTo(x, y + h + 12); ctx.moveTo(x + w, y + h + 4); ctx.lineTo(x + w, y + h + 12); ctx.stroke();
      if (py + 18 > innerHeight) py = y - 28;
      roundRect(ctx, x + w / 2 - tw / 2, py, tw, 17, 8); ctx.fill(); ctx.fillStyle = '#0b0b0b'; ctx.textAlign = 'center'; ctx.fillText(txt, x + w / 2, py + 9); ctx.textAlign = 'left';
    }
    ctx.restore();
  };
  Engine.prototype._ghost = function (ctx, g) {
    var a = g.src.getBoundingClientRect(), b = g.dst.getBoundingClientRect(), p = g.p;
    var x = a.left + (b.left - a.left) * p, y = a.top + (b.top - a.top) * p, w = a.width + (b.width - a.width) * p, h = a.height + (b.height - a.height) * p;
    ctx.save(); ctx.globalAlpha = g.alpha; ctx.strokeStyle = g.color; ctx.fillStyle = g.color; ctx.lineWidth = 1.5; ctx.setLineDash([7, 5]);
    ctx.globalAlpha = g.alpha * .08; ctx.fillRect(x, y, w, h); ctx.globalAlpha = g.alpha; ctx.strokeRect(x + .5, y + .5, w, h); ctx.setLineDash([]);
    ctx.font = '700 10px Manrope, sans-serif'; var tw = ctx.measureText(g.label).width + 12; roundRect(ctx, x, y - 20, tw, 17, 8); ctx.fill();
    ctx.fillStyle = '#0b0b0b'; ctx.textBaseline = 'middle'; ctx.fillText(g.label, x + 6, y - 11); ctx.restore();
  };

  YP.CursorEngine = Engine; YP.EASE = EASE; YP.clamp = clamp;
})();
