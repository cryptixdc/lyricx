/* LYRICX App Controller — Sound Gate, Spatial Track Explorer, Editorial Modal, Collectibles & Downloads */
(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- toast ---------- */
  var toast = $('#toast');
  var toastTimer = null;
  function notify(msg) {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove('show'); }, 2400);
  }

  /* ---------- subtle WebAudio ambient frequency & spatial chimes ---------- */
  var soundEnabled = false;
  var audioCtx = null;
  var padGain = null;
  var padOscs = [];

  function startAmbientSound() {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      if (!padGain) {
        padGain = audioCtx.createGain();
        padGain.gain.setValueAtTime(0.0001, audioCtx.currentTime);
        var filter = audioCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 520;
        padGain.connect(filter);
        filter.connect(audioCtx.destination);

        [110, 164.81, 220, 246.94, 329.63].forEach(function (freq) {
          var osc = audioCtx.createOscillator();
          osc.type = 'sine';
          osc.frequency.value = freq;
          var g = audioCtx.createGain();
          g.gain.value = 0.015;
          osc.connect(g);
          g.connect(padGain);
          osc.start();
          padOscs.push(osc);
        });
      }
      padGain.gain.cancelScheduledValues(audioCtx.currentTime);
      padGain.gain.exponentialRampToValueAtTime(0.45, audioCtx.currentTime + 0.9);
      soundEnabled = true;
      updateSoundBtn();
    } catch (_) {}
  }

  function stopAmbientSound() {
    soundEnabled = false;
    updateSoundBtn();
    if (audioCtx && padGain) {
      try {
        padGain.gain.cancelScheduledValues(audioCtx.currentTime);
        padGain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.4);
      } catch (_) {}
    }
  }

  function playChime(idx) {
    if (!soundEnabled || !audioCtx) return;
    try {
      var scale = [440, 493.88, 554.37, 659.25, 739.99, 880];
      var freq = scale[(idx || 0) % scale.length];
      var osc = audioCtx.createOscillator();
      var g = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.03, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.45);
      osc.connect(g);
      g.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.48);
    } catch (_) {}
  }

  function updateSoundBtn() {
    var btn = $('#soundBtn');
    if (!btn) return;
    btn.classList.toggle('on', soundEnabled);
    btn.setAttribute('aria-pressed', String(soundEnabled));
    btn.title = soundEnabled ? 'Mute ambient sound' : 'Turn ambient sound on';
  }

  var soundBtn = $('#soundBtn');
  if (soundBtn) {
    soundBtn.addEventListener('click', function () {
      if (soundEnabled) { stopAmbientSound(); notify('Sound muted'); }
      else { startAmbientSound(); notify('Ambient frequency enabled'); }
    });
  }
  window.LYRICX_SOUND = { chime: playChime };

  /* ---------- entry gate veil ---------- */
  var boot = $('#boot');
  if (boot) {
    var booted = false;
    try { booted = sessionStorage.getItem('lyricx-booted') === '1'; } catch (e) {}
    function dismissBoot(withSound) {
      try { sessionStorage.setItem('lyricx-booted', '1'); } catch (e) {}
      if (withSound) startAmbientSound();
      boot.classList.add('hide');
      setTimeout(function () { if (boot.parentNode) boot.parentNode.removeChild(boot); }, 680);
    }
    if (booted) {
      boot.parentNode.removeChild(boot);
    } else {
      var enterSoundBtn = $('#enterSoundBtn');
      var enterSilentBtn = $('#enterSilentBtn');
      if (enterSoundBtn) enterSoundBtn.addEventListener('click', function () { dismissBoot(true); });
      if (enterSilentBtn) enterSilentBtn.addEventListener('click', function () { dismissBoot(false); });
      setTimeout(function () {
        if (boot && !boot.classList.contains('hide')) dismissBoot(false);
      }, 3600);
    }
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
      notify(next === 'light' ? 'Bone parchment mode' : 'Obsidian dark mode');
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

  /* ---------- navigation ---------- */
  var menuBtn = $('#menuBtn');
  var links = $('#hudLinks');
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
  if (backTop) backTop.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });

  /* ---------- staggered scroll reveals & stat counters ---------- */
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
        }, { threshold: 0.08, rootMargin: '0px 0px -20px 0px' });
      }
      nodes.forEach(function (el, idx) {
        if (!el.style.getPropertyValue('--delay')) {
          el.style.setProperty('--delay', Math.min(idx % 6, 5) * 65 + 'ms');
        }
        io.observe(el);
      });
    } else {
      nodes.forEach(function (el) { el.classList.add('in'); });
    }
  }
  observeReveals($$('.reveal'));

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
        function step(now) {
          var p = Math.min(1, (now - start) / 850);
          var eased = 1 - Math.pow(1 - p, 3);
          var val = Math.round(target * eased);
          el.textContent = pad > 0 ? String(val).padStart(pad, '0') : String(val);
          if (p < 1) requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
      });
    }, { threshold: 0.35 });
    counterNodes.forEach(function (n) { counterIo.observe(n); });
  }

  /* ---------- micro tilt & magnetic interactions ---------- */
  function bindTilt(nodes) {
    if (reducedMotion) return;
    nodes.forEach(function (el) {
      if (el.dataset.tiltBound === '1') return;
      el.dataset.tiltBound = '1';
      var strength = parseFloat(el.getAttribute('data-tilt-strength') || '6');
      el.addEventListener('pointermove', function (e) {
        if (e.pointerType === 'touch') return;
        var rect = el.getBoundingClientRect();
        var px = (e.clientX - rect.left) / Math.max(1, rect.width);
        var py = (e.clientY - rect.top) / Math.max(1, rect.height);
        var rx = (0.5 - py) * strength;
        var ry = (px - 0.5) * strength;
        el.style.transform = 'perspective(900px) rotateX(' + rx.toFixed(2) + 'deg) rotateY(' + ry.toFixed(2) + 'deg) translateY(-3px)';
      });
      el.addEventListener('pointerleave', function () { el.style.transform = ''; });
    });
  }
  bindTilt($$('[data-tilt]'));

  /* ---------- curated 12 English tracks (official artwork & editorial reflections, NO lyrics) ---------- */
  var songs = [
    { t: 'Blinding Lights', a: 'The Weeknd', y: '2020', img: 'blinding-lights', note: 'Synth-driven midnight pulse anchored in chrome horizons and analog percussion.' },
    { t: 'Starboy', a: 'The Weeknd', y: '2016', img: 'starboy', note: 'Minimalist nocturnal groove sculpted with crisp low-end architecture and neon restraint.' },
    { t: 'Shape of You', a: 'Ed Sheeran', y: '2017', img: 'shape-of-you', note: 'Percussive acoustic marimba geometry propelled forward by tight vocal syncopation.' },
    { t: 'Perfect', a: 'Ed Sheeran', y: '2017', img: 'perfect', note: 'Classic waltz cadence bathed in amber candlelight strings and timeless melody.' },
    { t: 'Heat Waves', a: 'Glass Animals', y: '2020', img: 'heat-waves', note: 'Hazy late-summer shimmer layered over punchy sub-bass and nostalgic brass swells.' },
    { t: 'Sweater Weather', a: 'The Neighbourhood', y: '2012', img: 'sweater-weather', note: 'Monochrome coastal haze built from reverb guitars and effortless tempo shifts.' },
    { t: 'Yellow', a: 'Coldplay', y: '2000', img: 'yellow', note: 'Arena-sized warmth opening out of stripped guitars into luminous golden resolution.' },
    { t: 'The Night We Met', a: 'Lord Huron', y: '2015', img: 'the-night-we-met', note: 'Haunted folk waltz echoing through wide canyon reverb and wistful restraint.' },
    { t: 'Another Love', a: 'Tom Odell', y: '2012', img: 'another-love', note: 'Raw piano OST drama rising from whisper-quiet chords into orchestral catharsis.' },
    { t: 'Let Her Go', a: 'Passenger', y: '2012', img: 'let-her-go', note: 'Fingerpicked clarity paired with intimate acoustic storytelling in pure monochrome.' },
    { t: 'Die With A Smile', a: 'Bruno Mars & Lady Gaga', y: '2024', img: 'die-with-a-smile', note: 'Velvet vintage soul duet crowned by sweeping harmonies and classic analogue warmth.' },
    { t: 'Birds of a Feather', a: 'Billie Eilish', y: '2024', img: 'birds-of-a-feather', note: 'Weightless alt-pop synth shimmer paired with razor-sharp harmonic intimacy.' }
  ];

  /* ---------- Editorial Track Inspection Modal (.review-modal) ---------- */
  var modal = $('#trackModal');
  if (!modal && ($('#inventory') || $('#placesList'))) {
    modal = document.createElement('div');
    modal.id = 'trackModal';
    modal.className = 'review-modal';
    modal.setAttribute('aria-hidden', 'true');
    modal.innerHTML =
      '<div class="rm-dialog" role="dialog" aria-modal="true" aria-labelledby="rmTitle">' +
        '<div class="rm-head">' +
          '<span id="rmCounter">COLLECTIBLE 01 OF 12</span>' +
          '<div class="rm-head-btns">' +
            '<button type="button" class="rm-icon-btn" id="rmPrev" aria-label="Previous track">&lt;</button>' +
            '<button type="button" class="rm-icon-btn" id="rmNext" aria-label="Next track">&gt;</button>' +
            '<button type="button" class="rm-icon-btn" id="rmClose" aria-label="Close modal">×</button>' +
          '</div>' +
        '</div>' +
        '<div class="rm-body">' +
          '<img class="rm-art" id="rmArt" src="assets/albums/blinding-lights.jpg" alt="Blinding Lights official album cover">' +
          '<div>' +
            '<p class="eyebrow" style="margin-bottom:6px" id="rmArtistYear"></p>' +
            '<h2 style="font-family:var(--display);font-size:clamp(28px,4vw,42px);line-height:0.94;text-transform:uppercase" id="rmTitle"></h2>' +
            '<blockquote class="rm-quote" id="rmQuote"></blockquote>' +
            '<div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:18px">' +
              '<a class="btn-hairline primary" id="rmYtmLink" href="#" target="_blank" rel="noopener">PLAY ON YOUTUBE MUSIC ↗</a>' +
              '<a class="btn-hairline" href="download.html">GET LYRICX APP ▶</a>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(modal);
  }

  var activeIdx = 0;
  function renderQuoteWords(text) {
    return '“' + text.split(' ').map(function (w, i) {
      return '<span class="w" style="--i:' + i + '">' + w + '</span>';
    }).join(' ') + '”';
  }

  function openTrackModal(idx) {
    activeIdx = ((idx % songs.length) + songs.length) % songs.length;
    var s = songs[activeIdx];
    var ytmUrl = 'https://music.youtube.com/search?q=' + encodeURIComponent(s.t + ' ' + s.a);
    $('#rmCounter').textContent = 'COLLECTIBLE ' + String(activeIdx + 1).padStart(2, '0') + ' OF ' + songs.length;
    $('#rmArt').src = 'assets/albums/' + s.img + '.jpg';
    $('#rmArt').alt = s.t + ' official album cover';
    $('#rmArtistYear').textContent = s.a + ' · ' + s.y;
    $('#rmTitle').textContent = s.t;
    $('#rmQuote').innerHTML = renderQuoteWords(s.note);
    $('#rmYtmLink').href = ytmUrl;

    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    var orbs = $('#orbs');
    if (orbs) orbs.classList.add('dimmed');
    if (window.LYRICX_SCENE) window.LYRICX_SCENE.focusTrack(activeIdx);
    playChime(activeIdx);
    syncPlaceCard(activeIdx);
  }

  function closeTrackModal() {
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    var orbs = $('#orbs');
    if (orbs) orbs.classList.remove('dimmed');
  }

  if (modal) {
    $('#rmClose').addEventListener('click', closeTrackModal);
    $('#rmPrev').addEventListener('click', function () { openTrackModal(activeIdx - 1); });
    $('#rmNext').addEventListener('click', function () { openTrackModal(activeIdx + 1); });
    modal.addEventListener('click', function (e) { if (e.target === modal) closeTrackModal(); });
    document.addEventListener('keydown', function (e) {
      if (!modal.classList.contains('open')) return;
      if (e.key === 'Escape') closeTrackModal();
      if (e.key === 'ArrowLeft') openTrackModal(activeIdx - 1);
      if (e.key === 'ArrowRight') openTrackModal(activeIdx + 1);
    });
  }

  /* ---------- Left Frosted Spatial Inspector & Navigator (Home) ---------- */
  var placeList = $('#placesList');
  var indexToggleBtn = $('#indexToggleBtn');
  function syncPlaceCard(idx) {
    if (!placeList) return;
    $$('.pc-index-item', placeList).forEach(function (item, i) {
      item.classList.toggle('active', i === idx);
    });
  }

  if (window.LYRICX_SCENE && document.body.classList.contains('has-stage')) {
    window.LYRICX_SCENE.setTracks(songs, openTrackModal);
  }

  if (placeList) {
    placeList.innerHTML = songs.map(function (s, idx) {
      return '<button type="button" class="pc-index-item" data-idx="' + idx + '">' +
        '<i class="pc-index-dot"></i>' +
        '<span>' + s.t + ' — ' + s.a + '</span>' +
        '<em>' + s.y + '</em>' +
      '</button>';
    }).join('');
    $$('.pc-index-item', placeList).forEach(function (btn) {
      var i = parseInt(btn.getAttribute('data-idx'), 10);
      btn.addEventListener('pointerenter', function () {
        if (window.LYRICX_SCENE) window.LYRICX_SCENE.setHoveredIndex(i);
      });
      btn.addEventListener('pointerleave', function () {
        if (window.LYRICX_SCENE) window.LYRICX_SCENE.setHoveredIndex(-1);
      });
      btn.addEventListener('click', function () { openTrackModal(i); });
    });
  }

  if (indexToggleBtn && placeList) {
    indexToggleBtn.addEventListener('click', function () {
      var open = placeList.classList.toggle('open');
      indexToggleBtn.querySelector('span:last-child').textContent = open ? '− CLOSE' : '+ EXPAND';
    });
  }

  $$('.pc-thumb[data-idx]').forEach(function (thumb) {
    thumb.addEventListener('click', function () {
      openTrackModal(parseInt(thumb.getAttribute('data-idx'), 10));
    });
  });

  var prevNav = $('#prevTrackBtn');
  var nextNav = $('#nextTrackBtn');
  var resetNav = $('#resetStageBtn');
  var pnavLabel = $('#pnavLabel');
  if (prevNav && nextNav && resetNav) {
    prevNav.addEventListener('pointerenter', function () {
      if (pnavLabel) { pnavLabel.textContent = 'PREVIOUS: ' + songs[((activeIdx - 1) + songs.length) % songs.length].t; pnavLabel.hidden = false; }
    });
    nextNav.addEventListener('pointerenter', function () {
      if (pnavLabel) { pnavLabel.textContent = 'NEXT: ' + songs[(activeIdx + 1) % songs.length].t; pnavLabel.hidden = false; }
    });
    resetNav.addEventListener('pointerenter', function () {
      if (pnavLabel) { pnavLabel.textContent = 'RESET STAGE VIEW'; pnavLabel.hidden = false; }
    });
    [prevNav, nextNav, resetNav].forEach(function (b) {
      b.addEventListener('pointerleave', function () { if (pnavLabel) pnavLabel.hidden = true; });
    });
    prevNav.addEventListener('click', function () { openTrackModal(activeIdx - 1); });
    nextNav.addEventListener('click', function () { openTrackModal(activeIdx + 1); });
    resetNav.addEventListener('click', function () {
      if (modal) closeTrackModal();
      if (window.LYRICX_SCENE) window.LYRICX_SCENE.clearSelection();
      notify('Spatial orbit reset');
    });
  }

  /* ---------- Music Inventory Grid (Home preview + Music page) ---------- */
  var inventory = $('#inventory');
  if (inventory) {
    var limit = parseInt(inventory.getAttribute('data-limit'), 10);
    if (!limit || limit > songs.length) limit = songs.length;

    inventory.innerHTML = songs.slice(0, limit).map(function (s, idx) {
      var url = 'https://music.youtube.com/search?q=' + encodeURIComponent(s.t + ' ' + s.a);
      return '<a class="song-card reveal" data-tilt data-tilt-strength="5" data-song-idx="' + idx + '" href="' + url + '" target="_blank" rel="noopener">' +
        '<div class="cover-wrap"><img src="assets/albums/' + s.img + '.jpg" alt="' + s.t + ' official album cover"><span class="song-index">' + String(idx + 1).padStart(2, '0') + '</span></div>' +
        '<h3>' + s.t + '</h3><p class="artist">' + s.a + '</p>' +
        '<div class="song-meta"><span class="year-badge">' + s.y + '</span><span class="explore-btn">INSPECT ↗</span></div></a>';
    }).join('');

    var cards = $$('.song-card', inventory);
    observeReveals(cards);
    bindTilt(cards);
    cards.forEach(function (c) {
      c.addEventListener('click', function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        openTrackModal(parseInt(c.getAttribute('data-song-idx'), 10));
      });
    });
  }

  /* ---------- hero OS CTA + download page OS recommendation ---------- */
  var ua = navigator.userAgent || '';
  var detectedOs = /Android/i.test(ua) ? { id: 'android', label: 'ANDROID v1.2.0 APK', href: 'download.html#android' }
    : /Windows/i.test(ua) ? { id: 'windows', label: 'WINDOWS', href: 'download.html#app' }
    : /Mac OS X|Macintosh/i.test(ua) ? { id: 'macos', label: 'macOS', href: 'download.html#app' }
    : /Linux|X11/i.test(ua) ? { id: 'linux', label: 'LINUX', href: 'download.html#app' } : null;
  var heroOsCta = $('#heroOsCta');
  if (heroOsCta && detectedOs) {
    heroOsCta.textContent = 'DOWNLOAD FOR ' + detectedOs.label + ' ▶';
    heroOsCta.setAttribute('href', detectedOs.href);
  }
  var appGrid = $('#appGrid');
  if (appGrid) {
    if (detectedOs) {
      var card = appGrid.querySelector('[data-os="' + detectedOs.id + '"]');
      if (card) card.classList.add('recommended');
    }
    $$('.app-card .os-btn').forEach(function (a) {
      a.addEventListener('click', function () { notify('Starting download…'); });
    });
  }

  /* ---------- v1.1.0 Interactive Retro CRT Showcase ---------- */
  var crtMonitor = $('#crtDemoMonitor');
  if (crtMonitor) {
    var crtWords = $$('#crtLyricLine .crt-word');
    var crtTimeEl = $('#crtTimecode');
    var crtDbEl = $('#crtDbReadout');
    var crtBars = $$('#crtDbBars i');
    var crtSubEl = $('#crtSubPreview');
    var captureBtn = $('#crtToggleCapture');
    var paletteBtns = $$('[data-crt-pick]');
    var wordIndex = 2;
    var smpteSec = 845;
    var subLines = [
      'NO, I CAN\'T SLEEP UNTIL I FEEL YOUR TOUCH',
      'I SAID, OOH, I\'M DROWNING IN THE NIGHT',
      'OH, WHEN I\'M LIKE THIS, YOU\'RE THE ONE I TRUST'
    ];
    var subIdx = 0;

    paletteBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var pal = btn.getAttribute('data-crt-pick');
        crtMonitor.setAttribute('data-crt-palette', pal);
        crtMonitor.classList.remove('show-capture');
        if (captureBtn) captureBtn.classList.remove('active');
        paletteBtns.forEach(function (b) { b.classList.toggle('active', b === btn); });
        playChime(pal === 'green' ? 1 : pal === 'amber' ? 2 : 0);
        notify('CRT phosphor: ' + pal.toUpperCase());
      });
    });

    if (captureBtn) {
      captureBtn.addEventListener('click', function () {
        var showing = crtMonitor.classList.toggle('show-capture');
        captureBtn.classList.toggle('active', showing);
        captureBtn.textContent = showing ? 'LIVE INTERACTIVE DEMO' : 'VIEW REAL WEBGL2 CAPTURE';
        playChime(4);
      });
    }

    function updateCrtFrame() {
      var m = Math.floor(smpteSec / 60);
      var s = Math.floor(smpteSec % 60);
      var f = Math.floor((smpteSec * 30) % 30);
      if (crtTimeEl) {
        crtTimeEl.textContent = String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + ':' + String(f).padStart(2, '0');
      }
      var activeWord = Math.floor(wordIndex) % Math.max(1, crtWords.length);
      crtWords.forEach(function (w, idx) {
        w.classList.toggle('active', idx === activeWord);
        w.classList.toggle('trail', idx === activeWord - 1);
        w.classList.toggle('passed', idx < activeWord - 1);
      });
      var lvl = 0.55 + Math.sin(smpteSec * 4.5) * 0.25 + (activeWord % 2) * 0.14;
      var db = Math.round(-48 + lvl * 48);
      if (crtDbEl) crtDbEl.textContent = 'AUD ' + (db >= 0 ? '0' : db) + 'dB';
      crtBars.forEach(function (bar, i) {
        bar.classList.toggle('on', lvl >= (i + 1) / crtBars.length);
      });
    }

    updateCrtFrame();
    if (!reducedMotion) {
      setInterval(function () {
        smpteSec += 0.28;
        wordIndex += 0.55;
        if (Math.floor(wordIndex) % crtWords.length === 0 && crtSubEl) {
          subIdx = (subIdx + 1) % subLines.length;
          crtSubEl.textContent = subLines[subIdx];
        }
        updateCrtFrame();
      }, 280);
    }
  }
})();
