/* main.js — navigation, projects (filter/search/load more/dialog), contact form, GSAP reveals.
   The site is fully usable without this file's animation parts. */
(function () {
  'use strict';
  var YP = (window.YP = window.YP || {});
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------- Motion state (shared) ---------- */
  var KEY = 'yahiyaportfolio:motion';
  YP.motion = {
    get on() { return document.documentElement.getAttribute('data-motion') === 'on'; },
    set: function (on) {
      document.documentElement.setAttribute('data-motion', on ? 'on' : 'off');
      try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) {}
      var b = $('#motion-toggle');
      if (b) { b.setAttribute('aria-pressed', String(on)); $('#motion-state').textContent = on ? 'ON' : 'OFF'; }
      document.dispatchEvent(new CustomEvent('yp:motion', { detail: { on: on } }));
    },
    reduced: function () { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; }
  };

  /* ---------- Navigation ---------- */
  var toggle = $('#nav-toggle'), nav = $('#primary-nav');
  function closeNav(focus) {
    if (!nav || !nav.classList.contains('is-open')) return;
    nav.classList.remove('is-open'); toggle.setAttribute('aria-expanded', 'false'); toggle.setAttribute('aria-label', 'Open menu');
    if (focus) toggle.focus();
  }
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', String(open)); toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) closeNav(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeNav(true); });
  }
  var links = $$('[data-nav]'), map = {};
  links.forEach(function (a) { map[a.getAttribute('data-nav')] = a; });
  if ('IntersectionObserver' in window && links.length) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        links.forEach(function (a) { a.classList.remove('is-active'); a.removeAttribute('aria-current'); });
        var a = map[en.target.id]; if (a) { a.classList.add('is-active'); a.setAttribute('aria-current', 'true'); }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    ['home', 'about', 'work', 'skills', 'experience', 'contact'].forEach(function (id) { var el = document.getElementById(id); if (el) io.observe(el); });
  }

  /* ---------- Projects ---------- */
  var grid = $('#project-grid');
  if (grid) {
    var data = {}; try { JSON.parse($('#projects-data').textContent).forEach(function (p) { data[p.slug] = p; }); } catch (e) {}
    var cards = $$('.card', grid), filter = 'all', query = '', PAGE = 6, shown = PAGE;
    var more = $('#load-more'), empty = $('#project-empty'), status = $('#project-status');
    function apply() {
      var q = query.trim().toLowerCase();
      var match = cards.filter(function (c) {
        return (filter === 'all' || c.dataset.category === filter) && (!q || c.dataset.search.toLowerCase().indexOf(q) > -1);
      });
      cards.forEach(function (c) { c.hidden = true; });
      match.slice(0, shown).forEach(function (c) { c.hidden = false; });
      more.hidden = match.length <= shown;
      empty.hidden = match.length > 0;
      status.textContent = match.length + (match.length === 1 ? ' project' : ' projects') + ' shown';
    }
    $$('.filter').forEach(function (b) {
      b.addEventListener('click', function () {
        filter = b.dataset.filter; shown = PAGE;
        $$('.filter').forEach(function (x) { var on = x === b; x.classList.toggle('is-active', on); x.setAttribute('aria-pressed', String(on)); });
        apply();
      });
    });
    var search = $('#project-search');
    if (search) search.addEventListener('input', function () { query = search.value; shown = PAGE; apply(); });
    more.addEventListener('click', function () { shown += PAGE; apply(); });
    apply();

    /* Dialog */
    var dlg = $('#project-dialog'), opener = null;
    function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }
    function fillDialog(p) {
      var g = $('#pd-gallery'); g.textContent = '';
      var imgs = (p.gallery && p.gallery.length) ? p.gallery : (p.cover ? [{ src: p.cover, alt: p.title }] : []);
      if (imgs.length) {
        var main = el('img', 'pd__main'); main.src = imgs[0].src; main.alt = imgs[0].alt; g.appendChild(main);
        if (imgs.length > 1) {
          var th = el('div', 'pd__thumbs');
          imgs.forEach(function (im, i) {
            var b = el('button'); b.type = 'button'; b.setAttribute('aria-label', 'Show image ' + (i + 1) + ' of ' + imgs.length);
            if (i === 0) b.setAttribute('aria-current', 'true');
            var t = el('img'); t.src = im.src; t.alt = ''; t.loading = 'lazy'; b.appendChild(t);
            b.addEventListener('click', function () { main.src = im.src; main.alt = im.alt; $$('button', th).forEach(function (x) { x.removeAttribute('aria-current'); }); b.setAttribute('aria-current', 'true'); });
            th.appendChild(b);
          });
          g.appendChild(th);
        }
      }
      if (p.video) { /* privacy-aware: nothing loads from YouTube until the visitor clicks */
        var vb = el('button', 'video-btn', 'Play video (loads from YouTube)'); vb.type = 'button';
        vb.addEventListener('click', function () {
          var f = el('iframe', 'pd__video'); f.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(p.video) + '?autoplay=1';
          f.title = p.title + ' video'; f.allow = 'autoplay; encrypted-media; picture-in-picture'; f.allowFullscreen = true;
          vb.replaceWith(f); f.focus();
        });
        g.appendChild(vb);
      }
      $('#pd-meta').textContent = [p.category, p.year].filter(Boolean).join(' — ');
      $('#pd-title').textContent = p.title; $('#pd-summary').textContent = p.summary;
      var d = $('#pd-desc'); d.textContent = ''; if (p.description) d.appendChild(el('p', '', p.description));
      var f = $('#pd-facts'); f.textContent = '';
      if (p.role) { f.appendChild(el('dt', '', 'Role')); f.appendChild(el('dd', '', p.role)); }
      var tg = $('#pd-tags'); tg.textContent = ''; (p.tech || []).forEach(function (t) { tg.appendChild(el('span', '', t)); });
      var l = $('#pd-links'); l.textContent = '';
      [['live', 'Live demo'], ['source', 'GitHub']].forEach(function (k) {
        if (!p[k[0]]) return; var a = el('a', 'btn ' + (k[0] === 'live' ? 'btn--solid' : 'btn--ghost'), k[1]);
        a.href = p[k[0]]; a.target = '_blank'; a.rel = 'noopener noreferrer'; l.appendChild(a);
      });
    }
    grid.addEventListener('click', function (e) {
      var b = e.target.closest('[data-open]'); if (!b || !data[b.dataset.open]) return;
      opener = b; fillDialog(data[b.dataset.open]);
      dlg.showModal(); document.documentElement.classList.add('dialog-open'); dlg.scrollTop = 0;
    });
    $('#pd-close').addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); }); /* backdrop */
    dlg.addEventListener('close', function () {
      document.documentElement.classList.remove('dialog-open');
      var v = $('.pd__video', dlg); if (v) v.remove();
      if (opener) opener.focus(); /* focus returns to the initiating button; Escape is handled natively */
    });
  }

  /* ---------- Contact form ---------- */
  var form = $('#contact-form');
  if (form) {
    var st = $('#form-status'), btn = $('#contact-submit');
    function clearErr() { $$('.err', form).forEach(function (p) { p.textContent = ''; }); $$('[aria-invalid]', form).forEach(function (i) { i.removeAttribute('aria-invalid'); }); }
    form.addEventListener('submit', function (e) {
      e.preventDefault(); clearErr(); st.className = 'form__status'; st.textContent = 'Sending…'; btn.disabled = true;
      fetch(form.action, { method: 'POST', body: new FormData(form), headers: { 'X-Requested-With': 'XMLHttpRequest' }, credentials: 'same-origin' })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok && j.ok, j: j }; }); })
        .then(function (res) {
          if (res.ok) { /* success is shown ONLY after the backend confirms storage */
            st.className = 'form__status ok'; st.textContent = res.j.message; form.reset();
          } else {
            st.className = 'form__status bad'; st.textContent = res.j.message || 'Something went wrong. Please try again.';
            Object.keys(res.j.errors || {}).forEach(function (f) {
              if (f === 'general') {
                st.className = 'form__status bad'; st.textContent = (res.j.errors[f] || []).join(' ') || res.j.message;
                return;
              }
              var box = $('#err-' + f), inp = $('#id_' + f);
              if (box) box.textContent = res.j.errors[f].join(' ');
              if (inp) { inp.setAttribute('aria-invalid', 'true'); inp.setAttribute('aria-describedby', 'err-' + f); }
            });
          }
        })
        .catch(function () { st.className = 'form__status bad'; st.textContent = 'Could not reach the server. Your message was NOT sent.'; })
        .then(function () { btn.disabled = false; });
    });
  }

  /* ---------- GSAP reveals (only when the build animation is not running) ---------- */
  var gsapDone = false;
  YP.initReveals = function () {
    if (gsapDone || !window.gsap || !window.ScrollTrigger || !YP.motion.on || YP.motion.reduced()) return;
    if (document.documentElement.classList.contains('swarm-building')) return;
    gsapDone = true; gsap.registerPlugin(ScrollTrigger);
    ScrollTrigger.batch('[data-build]', {
      start: 'top 92%', once: true,
      onEnter: function (b) { gsap.fromTo(b, { opacity: 0, y: 28 }, { opacity: 1, y: 0, duration: .8, ease: 'power3.out', stagger: .06, clearProps: 'all' }); }
    });
    if (matchMedia('(pointer:fine)').matches) {
      var t = $('.hero__title'); if (t) gsap.to(t, { yPercent: -6, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
    }
  };

  /* ---------- Boot ---------- */
  window.addEventListener('load', function () {
    if (window.lucide) { try { lucide.createIcons(); } catch (e) {} }
    var b = $('#motion-toggle'); if (b) { var on = YP.motion.on; b.setAttribute('aria-pressed', String(on)); $('#motion-state').textContent = on ? 'ON' : 'OFF'; }
    document.dispatchEvent(new CustomEvent('yp:ready'));
  });
})();
