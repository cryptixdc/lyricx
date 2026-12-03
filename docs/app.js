/* LYRICX — Neon Morphism 3D interactions, cursor glow, magnetic buttons, scroll animations & curated English songs */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- toast ---------- */
  var toast = $('#toast'), toastTimer;
  function notify(msg) {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove('show'); }, 2300);
  }

  /* ---------- boot ---------- */
  var boot = $('#boot');
  if (boot) {
    var booted = false;
    try { booted = sessionStorage.getItem('lyricx-booted') === '1'; } catch (e) {}
    if (booted) {
      boot.parentNode.removeChild(boot);
    } else {
      var bootLines = $('#bootLines');
      ['LYRICX UNIVERSE v1.0.0', 'LOADING 3D AUDIO DIMENSION…'].forEach(function (line, i) {
        setTimeout(function () {
          if (!bootLines) return;
          var p = document.createElement('p');
          p.textContent = '> ' + line;
          bootLines.appendChild(p);
        }, 120 + i * 320);
      });
      try { sessionStorage.setItem('lyricx-booted', '1'); } catch (e) {}
      setTimeout(function () {
        boot.classList.add('hide');
        setTimeout(function () { if (boot.parentNode) boot.parentNode.removeChild(boot); }, 450);
      }, 1150);
    }
  }

  /* ---------- interactive glowing cursor ---------- */
  var cursorGlow = $('#cursorGlow');
  if (cursorGlow && !reducedMotion) {
    window.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      cursorGlow.classList.add('active');
      cursorGlow.style.left = e.clientX + 'px';
      cursorGlow.style.top = e.clientY + 'px';
    }, { passive: true });
    document.addEventListener('mouseleave', function () {
      cursorGlow.classList.remove('active');
    });
  }

  /* ---------- theme ---------- */
  var saved = null;
  try { saved = localStorage.getItem('lyricx-site-theme'); } catch (e) {}
  if (saved === 'light' || saved === 'dark') document.documentElement.setAttribute('data-theme', saved);
  var themeBtn = $('#themeBtn');
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem('lyricx-site-theme', next); } catch (e) {}
      notify(next === 'light' ? 'Light dimension active' : 'Dark dimension active');
    });
  }

  /* ---------- scroll progress + sticky HUD ---------- */
  var progressBar = $('#scrollProgressBar');
  var hud = $('.hud');
  function onScroll() {
    var scrollY = window.scrollY || window.pageYOffset || 0;
    if (hud) hud.classList.toggle('scrolled', scrollY > 24);
    if (progressBar) {
      var max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      var ratio = Math.min(1, Math.max(0, scrollY / max));
      progressBar.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
    }
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- year ---------- */
  var yearEl = $('#year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* ---------- staggered scroll reveals ---------- */
  var io = null;
  function observeReveals(nodes) {
    if (!nodes.length) return;
    if ('IntersectionObserver' in window && !reducedMotion) {
      if (!io) {
        io = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add('in');
              io.unobserve(entry.target);
            }
          });
        }, { threshold: 0.1, rootMargin: '0px 0px -24px 0px' });
      }
      nodes.forEach(function (el, idx) {
        if (!el.style.getPropertyValue('--delay')) {
          el.style.setProperty('--delay', Math.min(idx % 6, 5) * 70 + 'ms');
        }
        io.observe(el);
      });
    } else {
      nodes.forEach(function (el) { el.classList.add('in'); });
    }
  }
  observeReveals($$('.reveal'));

  /* ---------- animated stat counters ---------- */
  var counterNodes = $$('[data-count]');
  if (counterNodes.length && 'IntersectionObserver' in window && !reducedMotion) {
    var counterIo = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var el = entry.target;
        counterIo.unobserve(el);
        var target = parseInt(el.getAttribute('data-count'), 10);
        var pad = parseInt(el.getAttribute('data-pad') || '0', 10);
        if (!Number.isFinite(target)) return;
        var start = performance.now();
        var duration = 850;
        function step(now) {
          var p = Math.min(1, (now - start) / duration);
          var eased = 1 - Math.pow(1 - p, 3);
          el.textContent = pad > 0 ? String(Math.round(target * eased)).padStart(pad, '0') : String(Math.round(target * eased));
          if (p < 1) requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
      });
    }, { threshold: 0.35 });
    counterNodes.forEach(function (n) { counterIo.observe(n); });
  }

  /* ---------- 3D mouse-following card tilt ---------- */
  function bindTilt(nodes) {
    if (reducedMotion) return;
    nodes.forEach(function (el) {
      if (el.dataset.tiltBound === '1') return;
      el.dataset.tiltBound = '1';
      var strength = parseFloat(el.getAttribute('data-tilt-strength') || '10');
      el.addEventListener('pointermove', function (e) {
        if (e.pointerType === 'touch') return;
        var rect = el.getBoundingClientRect();
        var px = (e.clientX - rect.left) / Math.max(1, rect.width);
        var py = (e.clientY - rect.top) / Math.max(1, rect.height);
        var rx = (0.5 - py) * strength;
        var ry = (px - 0.5) * strength;
        el.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
        el.style.setProperty('--my', (py * 100).toFixed(1) + '%');
        el.style.transform = 'perspective(1000px) rotateX(' + rx.toFixed(2) + 'deg) rotateY(' + ry.toFixed(2) + 'deg) translateY(-5px)';
      });
      el.addEventListener('pointerleave', function () {
        el.style.transform = '';
      });
    });
  }
  bindTilt($$('[data-tilt]'));

  /* ---------- magnetic buttons ---------- */
  if (!reducedMotion) {
    $$('.magnetic').forEach(function (btn) {
      btn.addEventListener('pointermove', function (e) {
        if (e.pointerType === 'touch') return;
        var r = btn.getBoundingClientRect();
        var dx = (e.clientX - r.left - r.width / 2) * 0.16;
        var dy = (e.clientY - r.top - r.height / 2) * 0.16;
        btn.style.transform = 'translate3d(' + dx.toFixed(1) + 'px,' + (dy - 2).toFixed(1) + 'px,0)';
      });
      btn.addEventListener('pointerleave', function () {
        btn.style.transform = '';
      });
    });
  }

  /* ---------- navigation ---------- */
  var menuBtn = $('#menuBtn'), links = $('#hudLinks');
  if (menuBtn && links) {
    menuBtn.addEventListener('click', function () {
      var open = links.classList.toggle('open');
      menuBtn.classList.toggle('open', open);
      menuBtn.setAttribute('aria-expanded', String(open));
    });
    $$('#hudLinks a').forEach(function (a) {
      a.addEventListener('click', function () {
        links.classList.remove('open');
        menuBtn.classList.remove('open');
        menuBtn.setAttribute('aria-expanded', 'false');
      });
    });
  }

  var backTop = $('#backTop');
  if (backTop) {
    backTop.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
  }

  /* ---------- curated English songs (official artwork, varied neon accents, NO lyrics) ---------- */
  var accents = ['purple-pink', 'blue-cyan', 'orange-pink', 'violet-blue', 'cyan-green'];
  var songs = [
    { t: 'Blinding Lights', a: 'The Weeknd', y: '2020', img: 'blinding-lights' },
    { t: 'Starboy', a: 'The Weeknd', y: '2016', img: 'starboy' },
    { t: 'Shape of You', a: 'Ed Sheeran', y: '2017', img: 'shape-of-you' },
    { t: 'Perfect', a: 'Ed Sheeran', y: '2017', img: 'perfect' },
    { t: 'Heat Waves', a: 'Glass Animals', y: '2020', img: 'heat-waves' },
    { t: 'Sweater Weather', a: 'The Neighbourhood', y: '2012', img: 'sweater-weather' },
    { t: 'Yellow', a: 'Coldplay', y: '2000', img: 'yellow' },
    { t: 'The Night We Met', a: 'Lord Huron', y: '2015', img: 'the-night-we-met' },
    { t: 'Another Love', a: 'Tom Odell', y: '2012', img: 'another-love' },
    { t: 'Let Her Go', a: 'Passenger', y: '2012', img: 'let-her-go' },
    { t: 'Die With A Smile', a: 'Bruno Mars & Lady Gaga', y: '2024', img: 'die-with-a-smile' },
    { t: 'Birds of a Feather', a: 'Billie Eilish', y: '2024', img: 'birds-of-a-feather' }
  ];

  var inventory = $('#inventory');
  if (inventory) {
    var limit = parseInt(inventory.getAttribute('data-limit'), 10);
    if (!limit || limit > songs.length) limit = songs.length;

    inventory.innerHTML = songs.slice(0, limit).map(function (s, idx) {
      var url = 'https://music.youtube.com/search?q=' + encodeURIComponent(s.t + ' ' + s.a);
      var accent = accents[idx % accents.length];
      return '<a class="song-card reveal" data-tilt data-tilt-strength="9" data-accent="' + accent + '" href="' + url + '" target="_blank" rel="noopener">' +
        '<div class="cover-wrap"><img src="assets/albums/' + s.img + '.jpg" alt="' + s.t + ' official album cover" loading="lazy"><div class="cover-holo"></div><span class="collectible-badge">♪</span></div>' +
        '<h3>' + s.t + '</h3><p class="artist">' + s.a + '</p>' +
        '<div class="song-meta"><span class="year-badge">' + s.y + '</span><span class="year-badge">COLLECTIBLE</span></div>' +
        '<span class="explore-btn">EXPLORE ▶</span></a>';
    }).join('');

    var cards = $$('.song-card', inventory);
    observeReveals(cards);
    bindTilt(cards);
    cards.forEach(function (c) {
      c.addEventListener('click', function () { notify('Opening official music destination…'); });
    });
  }

  /* ---------- download page ---------- */
  var appGrid = $('#appGrid');
  if (appGrid) {
    var ua = navigator.userAgent || '';
    var os = /Android/i.test(ua) ? 'android'
      : /Windows/i.test(ua) ? 'windows'
      : /Mac OS X|Macintosh/i.test(ua) ? 'macos'
      : /Linux|X11/i.test(ua) ? 'linux' : '';
    if (os) {
      var card = appGrid.querySelector('[data-os="' + os + '"]');
      if (card) card.classList.add('recommended');
    }
    $$('.app-card .os-btn').forEach(function (a) {
      a.addEventListener('click', function () { notify('Starting download…'); });
    });
  }
})();
