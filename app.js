/* LyricXY v1.6.0 — Kerala Munnar Glassmorphism & Scenic Broadcast Controls */
(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function showToast(msg) {
    var toast = $('#toast');
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { toast.classList.remove('show'); }, 2400);
  }

  /* Theme Switcher (Dark CRT Tube vs Retro Manual Paper) */
  var root = document.documentElement;
  var themeBtn = $('#themeBtn');
  try {
    var savedTheme = localStorage.getItem('lyricx-site-theme');
    if (savedTheme === 'light' || savedTheme === 'dark') {
      root.setAttribute('data-theme', savedTheme);
    }
  } catch (e) {}

  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('lyricx-site-theme', next); } catch (e) {}
      showToast(next === 'light' ? 'MUNNAR MORNING MIST MODE' : 'MUNNAR TWILIGHT EMERALD MODE');
    });
  }

  /* Mobile Hamburger Drawer */
  var menuBtn = $('#menuBtn');
  var drawer = $('#mobileDrawer');
  if (menuBtn && drawer) {
    menuBtn.addEventListener('click', function () {
      var open = drawer.classList.toggle('open');
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    $$('#mobileDrawer a').forEach(function (a) {
      a.addEventListener('click', function () {
        drawer.classList.remove('open');
        menuBtn.setAttribute('aria-expanded', 'false');
      });
    });
  }

  /* Scroll Progress Bar */
  var progressBar = $('#scrollProgressBar');
  if (progressBar) {
    window.addEventListener('scroll', function () {
      var maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      var pct = Math.min(100, Math.max(0, (window.scrollY / maxScroll) * 100));
      progressBar.style.width = pct.toFixed(1) + '%';
    }, { passive: true });
  }

  /* Live Ticking VHS Timecode Clock (TC HH:MM:SS:FF) */
  var tcEl = $('#tcClock');
  if (tcEl) {
    var ff = 0;
    setInterval(function () {
      ff = (ff + 1) % 30;
      var d = new Date();
      var pad = function (n) { return String(n).padStart(2, '0'); };
      tcEl.textContent = 'MUNNAR // ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()) + ':' + pad(ff);
    }, 66);
  }

  /* Footer Year & Back to Top */
  var yearEl = $('#year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  var backTop = $('#backTop');
  if (backTop) {
    backTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  /* Hero Retro Monitor Channel Switcher + CRT Static Flash Wipe */
  var chBtns = $$('[data-ch-view]');
  var wipeEl = $('#crtWipe');
  var osdLabelEl = $('#crtOsdLabel');
  var chTagEl = $('#crtChTag');

  function activateChannel(view, badgeText, chCode) {
    if (wipeEl) {
      wipeEl.classList.remove('flash');
      void wipeEl.offsetWidth;
      wipeEl.classList.add('flash');
    }
    chBtns.forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-ch-view') === view);
    });
    $$('.stage-layer').forEach(function (layer) {
      layer.classList.toggle('active', layer.getAttribute('data-layer') === view);
    });
    if (osdLabelEl && badgeText) osdLabelEl.textContent = badgeText;
    if (chTagEl && chCode) chTagEl.textContent = chCode;
  }

  if (chBtns.length) {
    chBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var view = btn.getAttribute('data-ch-view');
        if (view !== 'canvas') {
          $$('[data-hero-mode]').forEach(function (m) { m.classList.remove('active'); });
        }
        activateChannel(
          view,
          btn.getAttribute('data-osd'),
          btn.getAttribute('data-ch-code')
        );
      });
    });
  }

  $$('[data-hero-mode]').forEach(function (el) {
    el.addEventListener('click', function () {
      var rawMode = el.getAttribute('data-hero-mode') || 'kerala';
      var m = rawMode.toUpperCase();
      activateChannel('canvas', 'LIVE ' + m + ' DECK', 'CH-20 // LIVE ' + m);
    });
  });
  var heroPlay = $('#heroPlayBtn');
  if (heroPlay) {
    heroPlay.addEventListener('click', function () {
      activateChannel('canvas', 'LIVE 3D STAGE', 'CH-20 // 3D MUNNAR & ALLEPPEY');
    });
  }

  /* Scroll Reveal Choreography (Pure 2D translateY) */
  var reveals = $$('.reveal');
  if (reveals.length) {
    var vh = window.innerHeight || 820;
    reveals.forEach(function (el) {
      if (el.getBoundingClientRect().top < vh + 40) el.classList.add('in');
    });
    if ('IntersectionObserver' in window) {
      var obs = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('in');
            obs.unobserve(entry.target);
          }
        });
      }, { threshold: 0.01, rootMargin: '80px 0px 80px 0px' });
      reveals.forEach(function (el) { if (!el.classList.contains('in')) obs.observe(el); });
    } else {
      reveals.forEach(function (el) { el.classList.add('in'); });
    }
    setTimeout(function () {
      reveals.forEach(function (el) { el.classList.add('in'); });
    }, 1200);
  }

  /* OS Auto-Detection for Direct v1.6.0 Release Download */
  var osBtn = $('#heroOsBtn');
  var osLabel = $('#heroOsLabel');
  if (osBtn && osLabel) {
    var ua = (navigator.userAgent || '').toLowerCase();
    var releaseBase = 'https://github.com/cryptixdc/lyricx/releases/download/v1.6.0/';
    if (ua.indexOf('android') !== -1) {
      osBtn.href = releaseBase + 'LyricXY-1.6.0-android.apk';
      osLabel.textContent = 'GET ANDROID v1.6.0 APK';
    } else if (ua.indexOf('mac') !== -1) {
      osBtn.href = releaseBase + 'LyricXY-1.6.0-arm64.dmg';
      osLabel.textContent = 'GET macOS v1.6.0 (.DMG)';
    } else if (ua.indexOf('linux') !== -1) {
      osBtn.href = releaseBase + 'LyricXY-1.6.0-linux-x86_64.AppImage';
      osLabel.textContent = 'GET LINUX AppImage';
    } else {
      osBtn.href = releaseBase + 'LyricXY-Setup-1.6.0.exe';
      osLabel.textContent = 'WINDOWS YTM v1.6.0 (.EXE)';
    }
  }

  /* Subtle Analog Synth Drone Toggle */
  var soundBtn = $('#soundBtn');
  var padCtx = null;
  var padGain = null;
  var padPlaying = false;
  if (soundBtn) {
    soundBtn.addEventListener('click', function () {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!padCtx) {
        padCtx = new Ctx();
        padGain = padCtx.createGain();
        padGain.gain.value = 0.0;
        var filter = padCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 390;
        padGain.connect(filter);
        filter.connect(padCtx.destination);
        [110, 164.81, 220].forEach(function (freq) {
          var osc = padCtx.createOscillator();
          osc.type = 'triangle';
          osc.frequency.value = freq;
          osc.connect(padGain);
          osc.start();
        });
      }
      if (padCtx.state === 'suspended') padCtx.resume();
      padPlaying = !padPlaying;
      padGain.gain.setTargetAtTime(padPlaying ? 0.032 : 0.0, padCtx.currentTime, 0.22);
      soundBtn.classList.toggle('active', padPlaying);
      showToast(padPlaying ? 'ANALOG SYNTH DRONE ON' : 'ANALOG SYNTH MUTED');
    });
  }

  /* 22-Visualizer Matrix Filter (about.html) */
  var filterBtns = $$('[data-viz-filter]');
  if (filterBtns.length) {
    filterBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var cat = btn.getAttribute('data-viz-filter');
        filterBtns.forEach(function (b) { b.classList.toggle('active', b === btn); });
        $$('.viz-tile').forEach(function (tile) {
          var tileCat = tile.getAttribute('data-cat') || 'all';
          tile.style.display = (cat === 'all' || tileCat === cat) ? 'flex' : 'none';
        });
      });
    });
  }
})();
