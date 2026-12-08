/* LYRICX v1.3.0 — UI Interactions, Theme, Ambient Audio & OS Installer Router */
(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function showToast(msg) {
    var toast = $('#toast');
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { toast.classList.remove('show'); }, 2600);
  }

  /* Theme Switcher */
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
      showToast(next === 'light' ? 'Optic Light Studio active' : 'Obsidian Dark Studio active');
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

  /* Footer Year & Back to Top */
  var yearEl = $('#year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  var backTop = $('#backTop');
  if (backTop) {
    backTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  /* Hero Optical Stage View Switcher (Reel / Live Canvas / Hardware Studio) */
  var stageTabs = $$('[data-stage-view]');
  function switchHeroLayer(view) {
    stageTabs.forEach(function (t) { t.classList.toggle('active', t.getAttribute('data-stage-view') === view); });
    $$('.stage-layer').forEach(function (layer) {
      layer.classList.toggle('active', layer.getAttribute('data-layer') === view);
    });
  }
  if (stageTabs.length) {
    stageTabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        switchHeroLayer(tab.getAttribute('data-stage-view'));
      });
    });
  }
  $$('[data-hero-mode], #heroPlayBtn').forEach(function (el) {
    el.addEventListener('click', function () {
      switchHeroLayer('canvas');
    });
  });

  /* OS Auto-Detection for Direct v1.3.0 Release Download */
  var osBtn = $('#heroOsBtn');
  var osLabel = $('#heroOsLabel');
  if (osBtn && osLabel) {
    var ua = (navigator.userAgent || '').toLowerCase();
    var releaseBase = 'https://github.com/cryptixdc/lyricx/releases/download/v1.3.0/';
    if (ua.indexOf('android') !== -1) {
      osBtn.href = releaseBase + 'LYRICX-1.3.0-android.apk';
      osLabel.textContent = 'DOWNLOAD ANDROID v1.3.0 APK';
    } else if (ua.indexOf('mac') !== -1) {
      osBtn.href = releaseBase + 'LYRICX-1.3.0-arm64.dmg';
      osLabel.textContent = 'DOWNLOAD macOS v1.3.0 (.DMG)';
    } else if (ua.indexOf('linux') !== -1) {
      osBtn.href = releaseBase + 'LYRICX-1.3.0-linux-x86_64.AppImage';
      osLabel.textContent = 'DOWNLOAD LINUX AppImage';
    } else {
      osBtn.href = releaseBase + 'LYRICX-Setup-1.3.0.exe';
      osLabel.textContent = 'DOWNLOAD WINDOWS v1.3.0 (.EXE)';
    }
  }

  /* Subtle Warm Ambient Optical Pad (Optional Sound Toggle) */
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
        filter.frequency.value = 420;
        padGain.connect(filter);
        filter.connect(padCtx.destination);
        [110, 164.81, 220, 277.18].forEach(function (freq) {
          var osc = padCtx.createOscillator();
          osc.type = 'sine';
          osc.frequency.value = freq;
          osc.connect(padGain);
          osc.start();
        });
      }
      if (padCtx.state === 'suspended') padCtx.resume();
      padPlaying = !padPlaying;
      padGain.gain.setTargetAtTime(padPlaying ? 0.03 : 0.0, padCtx.currentTime, 0.25);
      soundBtn.classList.toggle('active', padPlaying);
      showToast(padPlaying ? 'Ambient optic drone enabled' : 'Ambient drone muted');
    });
  }

  /* 20-Visualizer Matrix Filter (about.html) */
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
