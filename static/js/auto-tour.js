/* auto-tour.js — scripted scrolling through the page for the build presentation.
   Never hijacks normal scrolling: any wheel / touch / key scroll by the visitor interrupts it
   and pauses the animation (Resume continues). Driven by the engine clock, so Pause and speed apply. */
(function () {
  'use strict';
  var YP = (window.YP = window.YP || {});
  var maxY = function () { return Math.max(0, document.documentElement.scrollHeight - innerHeight); };

  var Tour = (YP.autoTour = {
    enabled: true, moving: false, token: 0,
    scrollTo: function (y, dur) {
      var eng = YP.build && YP.build.engine, self = this;
      if (!eng) return Promise.resolve();
      var from = window.scrollY, to = YP.clamp(y, 0, maxY()), tok = ++this.token;
      this.moving = true;
      return eng.tween(dur, function (t) { if (tok === self.token) window.scrollTo(0, from + (to - from) * t); }, YP.EASE.inOut)
        .then(function () { if (tok === self.token) self.moving = false; });
    },
    /* One "page" down. Resolves false when already at the bottom. */
    step: function () {
      if (window.scrollY >= maxY() - 2) return Promise.resolve(false);
      return this.scrollTo(window.scrollY + innerHeight * .7, 1000).then(function () { return true; });
    },
    interrupt: function () {
      if (!this.moving) return;
      this.token++; this.moving = false;
      if (YP.build) YP.build.pause('You took control — press Resume');
    }
  });

  ['wheel', 'touchmove', 'mousedown'].forEach(function (ev) {
    window.addEventListener(ev, function (e) {
      if (ev === 'mousedown' && e.target.closest && e.target.closest('.mc, .mc__tab')) return;
      Tour.interrupt();
    }, { passive: true });
  });
  window.addEventListener('keydown', function (e) {
    if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].indexOf(e.key) > -1 && !(e.target.closest && e.target.closest('.mc'))) Tour.interrupt();
  });
})();
