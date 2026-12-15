/* LyricXY Browser Studio & Interactive AOD Simulator — Real WebAudio FFT + LRC Parser + Canvas Engines */
(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var DEFAULT_LRC = [
    '[00:00.00]Lanterns drift across emerald Alleppey backwaters',
    '[00:03.20]Silver mist floats over Kerala Munnar tea hills',
    '[00:06.50]Fireworks bloom like Hanabi while Sonnet verse glows',
    '[00:09.80]Twenty synced engines in LyricXY v1.6.0 Munnar & Alleppey',
    '[00:13.20]Word-locked lantern reflections and monsoon ripples',
    '[00:16.80]Load your own track and LRC in Live Studio'
  ].join('\n');

  function parseLrc(text) {
    var out = [];
    var re = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;
    String(text || '').split(/\r?\n/).forEach(function (line) {
      var times = [];
      var m;
      re.lastIndex = 0;
      while ((m = re.exec(line)) !== null) {
        var frac = m[3] ? Number('0.' + m[3]) : 0;
        times.push(Number(m[1]) * 60 + Number(m[2]) + frac);
      }
      var clean = line.replace(/\[[^\]]*\]/g, '').trim();
      if (times.length && clean) {
        times.forEach(function (t) { out.push({ t: t, text: clean, words: clean.split(/\s+/) }); });
      }
    });
    out.sort(function (a, b) { return a.t - b.t; });
    return out;
  }

  /* Lightweight WebAudio demo synth + real AnalyserNode (or external <audio>) */
  var audioCtx = null;
  var analyser = null;
  var synthPlaying = false;
  var synthTimer = null;
  var synthStep = 0;
  var externalAudio = null;
  var externalSource = null;
  var externalLoaded = false;

  function ensureAudio() {
    if (!audioCtx) {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.78;
      analyser.connect(audioCtx.destination);
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  function triggerSynthNote() {
    if (!audioCtx || !analyser) return;
    var now = audioCtx.currentTime;
    var bassNotes = [55, 55, 65.41, 73.42, 82.41, 73.42, 65.41, 49];
    var arpNotes = [220, 277.18, 329.63, 440, 329.63, 493.88, 554.37, 440];
    var idx = synthStep % bassNotes.length;

    // Warm sub bass pulse every 2 steps
    if (synthStep % 2 === 0) {
      var sub = audioCtx.createOscillator();
      var subGain = audioCtx.createGain();
      sub.type = 'triangle';
      sub.frequency.setValueAtTime(bassNotes[idx], now);
      subGain.gain.setValueAtTime(0.16, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      sub.connect(subGain);
      subGain.connect(analyser);
      sub.start(now);
      sub.stop(now + 0.36);
    }

    // Plucky retro synth arp
    var lead = audioCtx.createOscillator();
    var filter = audioCtx.createBiquadFilter();
    var leadGain = audioCtx.createGain();
    lead.type = 'sawtooth';
    lead.frequency.setValueAtTime(arpNotes[(synthStep * 3) % arpNotes.length], now);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, now);
    filter.frequency.exponentialRampToValueAtTime(380, now + 0.22);
    leadGain.gain.setValueAtTime(0.055, now);
    leadGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.24);
    lead.connect(filter);
    filter.connect(leadGain);
    leadGain.connect(analyser);
    lead.start(now);
    lead.stop(now + 0.25);

    synthStep += 1;
  }

  function toggleDemoSynth(btn) {
    if (externalLoaded && externalAudio) {
      if (externalAudio.paused) {
        ensureAudio();
        var playPromise = externalAudio.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise.then(function () {
            if (btn) btn.textContent = '■ PAUSE TRACK';
          }).catch(function () {
            if (btn) btn.textContent = '▶ PLAY TRACK';
          });
        } else if (btn) {
          btn.textContent = '■ PAUSE TRACK';
        }
      } else {
        externalAudio.pause();
        if (btn) btn.textContent = '▶ PLAY TRACK';
      }
      return;
    }

    if (synthPlaying) {
      synthPlaying = false;
      clearInterval(synthTimer);
      synthTimer = null;
      if (btn) btn.textContent = btn.getAttribute('data-idle-label') || '▶ PLAY LIVE DEMO SYNTH';
      return;
    }

    ensureAudio();
    synthPlaying = true;
    triggerSynthNote();
    synthTimer = setInterval(triggerSynthNote, 210);
    if (btn) btn.textContent = '■ STOP DEMO SYNTH';
  }

  /* Bind interactive visualizer canvas (shared by Hero & Studio) */
  function mountStage(config) {
    var canvas = $(config.canvasSelector);
    if (!canvas) return null;
    var ctx = canvas.getContext('2d');
    var lines = parseLrc(DEFAULT_LRC);
    var mode = config.defaultMode || 'kerala';
    var palette = config.defaultPalette || 'rgb';
    var clockSec = 0;
    var lastNow = performance.now();
    var freqData = new Uint8Array(64);
    var lastAlleppeyKey = '';
    var lastBassPulse = 0;
    var ripples = [];
    var hanabiShells = [];
    var lastHanabiKey = '';

    for (var ri = 0; ri < 18; ri++) {
      ripples.push({
        x: (ri + 0.5) / 18,
        y: 0.62 + ((ri * 37) % 34) / 100,
        age: (ri % 6) * 0.32,
        maxAge: 1.9,
        gold: ri % 4 === 0,
      });
    }

    var stageW = 640;
    var stageH = 360;
    var rafScheduled = false;
    var munnar3d = null;

    if (typeof window !== 'undefined' && canvas.parentNode) {
      import('./munnarStudio3d.js?v=26').then(function (mod) {
        if (mod && typeof mod.createMunnarStudio3D === 'function') {
          munnar3d = mod.createMunnarStudio3D(canvas.parentNode, palette);
          if (munnar3d) {
            munnar3d.setSize(stageW, stageH);
            munnar3d.setVisible(mode === 'kerala');
            scheduleFrame();
          }
        }
      }).catch(function () { munnar3d = null; });
    }

    function resize() {
      var rect = canvas.getBoundingClientRect();
      stageW = rect.width || 640;
      stageH = rect.height || 360;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(320, Math.round(stageW * dpr));
      canvas.height = Math.max(200, Math.round(stageH * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (munnar3d) munnar3d.setSize(stageW, stageH);
      if (reduced) drawFrame(performance.now());
    }
    window.addEventListener('resize', resize);
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(resize).observe(canvas);
    }

    var PALETTES = {
      rgb: { bg: '#050814', fg: '#ecfeff', accent: '#00f5d4', trail: '#ff3cac', sub: 'rgba(200, 232, 255, 0.56)' },
      green: { bg: '#031008', fg: '#d6ffe6', accent: '#4dff91', trail: '#1ed96a', sub: 'rgba(140, 255, 185, 0.56)' },
      amber: { bg: '#100802', fg: '#fff1cc', accent: '#ffb84d', trail: '#e08924', sub: 'rgba(255, 200, 120, 0.56)' }
    };

    function drawFrame(now) {
      rafScheduled = false;
      var dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      var W = stageW;
      var H = stageH;
      var pal = PALETTES[palette] || PALETTES.rgb;

      if (externalLoaded && externalAudio && !externalAudio.paused) {
        clockSec = externalAudio.currentTime;
      } else {
        clockSec += reduced ? 0 : dt;
      }

      var totalLoop = (lines.length ? lines[lines.length - 1].t + 3.4 : 20);
      var songTime = externalLoaded ? clockSec : (clockSec % totalLoop);

      // Read real AnalyserNode bins or fallback harmonic envelope
      var energy = 0;
      var bass = 0;
      if (analyser && (synthPlaying || (externalAudio && !externalAudio.paused))) {
        analyser.getByteFrequencyData(freqData);
        for (var k = 0; k < 32; k++) energy += freqData[k];
        for (var b = 0; b < 6; b++) bass += freqData[b];
        energy /= (32 * 255);
        bass /= (6 * 255);
      } else {
        for (var f = 0; f < 32; f++) {
          var v = 0.25 + 0.28 * Math.sin(songTime * 3.1 + f * 0.42) + 0.14 * Math.cos(songTime * 6.2 - f * 0.2);
          freqData[f] = Math.round(Math.max(0, Math.min(1, v)) * 220);
        }
        energy = 0.34 + 0.18 * Math.sin(songTime * 3.2);
        bass = 0.38 + 0.22 * Math.sin(songTime * 2.1);
      }

      // Active line + next line + word progress
      var lineIdx = 0;
      for (var i = 0; i < lines.length; i++) {
        if (lines[i].t <= songTime + 0.15) lineIdx = i;
        else break;
      }
      var curLine = lines[lineIdx] || { t: 0, text: 'LyricXY AUDIO ENGINE', words: ['LyricXY', 'AUDIO', 'ENGINE'] };
      var nextLine = lines[(lineIdx + 1) % Math.max(1, lines.length)];
      var nextT = lines[lineIdx + 1] ? lines[lineIdx + 1].t : curLine.t + 3.4;
      var lineProgress = Math.max(0, Math.min(1, (songTime - curLine.t) / Math.max(0.5, nextT - curLine.t)));

      // If 3D Three.js Munnar stage is active, render full 3D WebGL stage and draw transparent HUD badge only
      if (mode === 'kerala' && munnar3d) {
        munnar3d.setVisible(true);
        munnar3d.setPalette(palette);
        var glWords = curLine.words || [];
        var glActiveIdx = Math.min(Math.max(0, glWords.length - 1), Math.floor(lineProgress * Math.max(1, glWords.length)));
        munnar3d.update({
          dt: dt,
          songTime: songTime,
          bass: bass,
          energy: energy,
          reduced: reduced,
          words: glWords,
          activeWordIdx: glActiveIdx,
          lineProgress: lineProgress,
          nextText: (nextLine && nextLine.text !== curLine.text) ? nextLine.text : ''
        });
        ctx.clearRect(0, 0, W, H);
      } else {
        if (munnar3d) munnar3d.setVisible(false);
        // Clear background per visualizer style
        ctx.fillStyle = pal.bg;
        ctx.fillRect(0, 0, W, H);
      }

      if (mode === 'kerala' && !munnar3d) {
        // 3D Perspective Kerala Munnar misty tea-hills, diagonal god-rays, curved cascade & 3D-projected Neelakurinji blooms
        var skyG = ctx.createLinearGradient(0, 0, 0, H);
        skyG.addColorStop(0, '#04120e');
        skyG.addColorStop(0.55, '#09241b');
        skyG.addColorStop(1, '#12392d');
        ctx.fillStyle = skyG;
        ctx.fillRect(0, 0, W, H);

        // Volumetric diagonal crepuscular god-ray shafts
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (var rg = 0; rg < 4; rg++) {
          var rx0 = W * (0.14 + rg * 0.23) + Math.sin(songTime * 0.3 + rg) * 18;
          var rGrad = ctx.createLinearGradient(rx0, 0, rx0 - 52, H * 0.85);
          rGrad.addColorStop(0, 'rgba(253, 230, 138, 0.08)');
          rGrad.addColorStop(0.5, 'rgba(110, 231, 183, ' + (0.08 + bass * 0.09).toFixed(3) + ')');
          rGrad.addColorStop(1, 'rgba(167, 139, 250, 0)');
          ctx.fillStyle = rGrad;
          ctx.beginPath();
          ctx.moveTo(rx0 - 18, 0);
          ctx.lineTo(rx0 + 26, 0);
          ctx.lineTo(rx0 - 34, H * 0.9);
          ctx.lineTo(rx0 - 92, H * 0.9);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        // Diagonal Verci shooting line-stars across upper sky
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (var ss = 0; ss < 4; ss++) {
          var sp = ((songTime * 0.42 + ss * 0.27) % 1);
          var sx0 = W * (0.1 + ss * 0.22) + sp * 110;
          var sy0 = H * (0.08 + (ss % 2) * 0.09) + sp * 34;
          var sa = Math.sin(sp * Math.PI) * 0.85;
          var sg = ctx.createLinearGradient(sx0 - 46, sy0 - 14, sx0, sy0);
          sg.addColorStop(0, 'rgba(167, 139, 250, 0)');
          sg.addColorStop(1, 'rgba(253, 230, 138, ' + sa.toFixed(3) + ')');
          ctx.strokeStyle = sg;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(sx0 - 46, sy0 - 14);
          ctx.lineTo(sx0, sy0);
          ctx.stroke();
        }
        ctx.restore();

        var drawHill = function (baseF, ampF, fA, fB, ph, col, terrace) {
          ctx.beginPath();
          ctx.moveTo(0, H);
          var ys = [];
          for (var hi = 0; hi <= 36; hi++) {
            var u = hi / 36;
            var y = H * baseF - (Math.sin(u * Math.PI * fA + ph + songTime * 0.16) * 0.62 + Math.cos(u * Math.PI * fB - ph * 0.7) * 0.38) * H * ampF - bass * H * 0.018;
            ys.push(y);
            ctx.lineTo(u * W, y);
          }
          ctx.lineTo(W, H);
          ctx.closePath();
          ctx.fillStyle = col;
          ctx.fill();
          if (terrace) {
            ctx.strokeStyle = 'rgba(110, 231, 183, 0.22)';
            ctx.lineWidth = 1;
            for (var tr = 1; tr <= 2; tr++) {
              ctx.beginPath();
              for (var ti = 0; ti <= 36; ti++) {
                var tx = (ti / 36) * W;
                var ty = ys[ti] + tr * 10;
                if (ti === 0) ctx.moveTo(tx, ty);
                else ctx.lineTo(tx, ty);
              }
              ctx.stroke();
            }
          }
        };

        drawHill(0.62, 0.12, 2.2, 4.1, 0.4, '#0c2a21', false);
        // Curved cascading Attukad cliff waterfall
        var wfX = W * 0.18;
        var wfT = H * 0.56;
        var wfB = H * 0.76;
        var wfG = ctx.createLinearGradient(wfX, wfT, wfX + 6, wfB);
        wfG.addColorStop(0, 'rgba(167, 243, 208, 0.55)');
        wfG.addColorStop(1, 'rgba(209, 250, 229, 0.05)');
        ctx.fillStyle = wfG;
        ctx.beginPath();
        ctx.moveTo(wfX - 3, wfT);
        ctx.quadraticCurveTo(wfX + 2, (wfT + wfB) * 0.5, wfX + 9, wfB);
        ctx.lineTo(wfX - 8, wfB);
        ctx.quadraticCurveTo(wfX - 3, (wfT + wfB) * 0.5, wfX + 2, wfT);
        ctx.closePath();
        ctx.fill();
        drawHill(0.73, 0.095, 2.8, 5.2, 1.9, '#0f382b', true);
        drawHill(0.85, 0.065, 3.1, 6.4, 3.3, '#061a14', true);

        // Volumetric drifting mist & glowing 3D-projected 5-petal Neelakurinji blossoms + fireflies
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (var kf = 0; kf < 26; kf++) {
          var kfx = ((kf * 67 + songTime * (14 + (kf % 4) * 5)) % (W + 40)) - 20;
          var kfy = H * (0.2 + ((kf * 31) % 62) / 100) + Math.sin(songTime * 1.4 + kf) * 12;
          if (kf % 3 === 0) {
            // Draw tumbling 5-petal 3D Neelakurinji blossom
            var petR = 4.5 + (kf % 4) * 1.6;
            var tilt = Math.cos(songTime * 1.2 + kf) * 0.55;
            ctx.save();
            ctx.translate(kfx, kfy);
            ctx.rotate(songTime * 0.9 + kf);
            ctx.scale(1, Math.max(0.45, Math.abs(tilt)));
            ctx.fillStyle = 'rgba(167, 139, 250, 0.72)';
            for (var p5 = 0; p5 < 5; p5++) {
              var pa = (p5 / 5) * Math.PI * 2;
              ctx.beginPath();
              ctx.ellipse(Math.cos(pa) * petR * 0.55, Math.sin(pa) * petR * 0.55, petR * 0.55, petR * 0.25, pa, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.fillStyle = '#fde68a';
            ctx.beginPath();
            ctx.arc(0, 0, 1.6, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          } else {
            var kr = 2.2 + ((kf % 3) * 1.4);
            ctx.fillStyle = kf % 2 === 0 ? 'rgba(110, 231, 183, 0.45)' : 'rgba(253, 230, 138, 0.55)';
            ctx.beginPath();
            ctx.arc(kfx, kfy, kr, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      } else if (mode === 'alleppey') {
        // Dark-emerald Alleppey Backwaters sky, horizon reflection lagoon, palms, Kettuvallam, rain ripples & floating oil-lanterns
        var horizonY = H * 0.54;
        var aSky = ctx.createLinearGradient(0, 0, 0, horizonY);
        aSky.addColorStop(0, '#020810');
        aSky.addColorStop(0.65, '#072226');
        aSky.addColorStop(1, '#0d3632');
        ctx.fillStyle = aSky;
        ctx.fillRect(0, 0, W, horizonY + 2);

        // Soft moon halo behind monsoon clouds
        var moonX = W * 0.72;
        var moonY = H * 0.21;
        var mHalo = ctx.createRadialGradient(moonX, moonY, 4, moonX, moonY, H * 0.26);
        mHalo.addColorStop(0, 'rgba(253, 230, 138, 0.36)');
        mHalo.addColorStop(0.4, 'rgba(110, 231, 183, 0.14)');
        mHalo.addColorStop(1, 'rgba(7, 34, 38, 0)');
        ctx.fillStyle = mHalo;
        ctx.fillRect(0, 0, W, horizonY);

        // Dark-emerald backwater plane
        var waterG = ctx.createLinearGradient(0, horizonY, 0, H);
        waterG.addColorStop(0, '#092e28');
        waterG.addColorStop(0.45, '#041d19');
        waterG.addColorStop(1, '#020c0b');
        ctx.fillStyle = waterG;
        ctx.fillRect(0, horizonY, W, H - horizonY);

        // Drifting Kettuvallam (houseboat) silhouette & water reflection
        var boatX = ((W * 0.16 + songTime * 14) % (W + 160)) - 80;
        var boatBob = Math.sin(songTime * 1.9) * 2.2;
        var boatY = horizonY - 2 + boatBob;
        ctx.save();
        ctx.translate(boatX, boatY);
        ctx.fillStyle = '#030d0b';
        // Hull
        ctx.beginPath();
        ctx.moveTo(-42, 0);
        ctx.quadraticCurveTo(0, 6, 46, -1);
        ctx.lineTo(36, 7);
        ctx.lineTo(-34, 7);
        ctx.closePath();
        ctx.fill();
        // Arched thatched canopy
        ctx.beginPath();
        ctx.moveTo(-26, 0);
        ctx.quadraticCurveTo(0, -24, 24, 0);
        ctx.closePath();
        ctx.fill();
        // Warm lantern cabin glow + mirrored shimmer
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(-6, -8, 12, 5);
        ctx.restore();

        // Reflected amber houseboat column in backwaters
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (var rs = 0; rs < 6; rs++) {
          var rw = 12 - rs * 1.4;
          var rxOff = Math.sin(songTime * 4.5 + rs * 0.9) * (3 + bass * 4);
          ctx.fillStyle = 'rgba(251, 191, 36, ' + (0.24 - rs * 0.032).toFixed(3) + ')';
          ctx.fillRect(boatX - rw * 0.5 + rxOff, horizonY + 6 + rs * 7, rw, 3);
        }
        ctx.restore();

        // Silhouetted swaying coconut palms (left & right shore + mirrored reflection)
        var drawPalm = function (px, baseY, lean, scale, flipY, ph) {
          var sway = Math.sin(songTime * 1.45 + ph) * (0.09 + bass * 0.08);
          ctx.save();
          ctx.translate(px, baseY);
          if (flipY) {
            ctx.scale(1, -0.58);
            ctx.globalAlpha = 0.28;
          }
          ctx.fillStyle = '#020b09';
          ctx.strokeStyle = '#020b09';
          var topX = lean * 24 * scale + sway * 18 * scale;
          var topY = -88 * scale;
          ctx.lineWidth = 4.6 * scale;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(lean * 10 * scale, -44 * scale, topX, topY);
          ctx.stroke();
          for (var fr = 0; fr < 7; fr++) {
            var fa = -Math.PI + (fr / 6) * Math.PI + sway * 1.3;
            var fl = (32 + (fr % 2) * 8) * scale;
            ctx.lineWidth = 2.1 * scale;
            ctx.beginPath();
            ctx.moveTo(topX, topY);
            ctx.quadraticCurveTo(
              topX + Math.cos(fa) * fl * 0.55,
              topY + Math.sin(fa) * fl * 0.35 - 6 * scale,
              topX + Math.cos(fa) * fl,
              topY + Math.sin(fa) * fl * 0.72 + 12 * scale
            );
            ctx.stroke();
          }
          ctx.restore();
        };
        drawPalm(W * 0.09, horizonY + 4, 0.85, 0.95, false, 0.2);
        drawPalm(W * 0.16, horizonY + 8, 0.65, 0.75, false, 1.4);
        drawPalm(W * 0.91, horizonY + 4, -0.85, 1.0, false, 2.5);
        drawPalm(W * 0.84, horizonY + 8, -0.6, 0.72, false, 3.8);
        drawPalm(W * 0.09, horizonY + 4, 0.85, 0.95, true, 0.2);
        drawPalm(W * 0.91, horizonY + 4, -0.85, 1.0, true, 2.5);

        // Horizontal shimmering wave scan lines on water surface
        ctx.save();
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.16)';
        ctx.lineWidth = 1;
        for (var wl = 0; wl < 11; wl++) {
          var wt = wl / 10;
          var wy = horizonY + 10 + wt * (H - horizonY - 14);
          var wxOff = Math.sin(songTime * 2.4 + wl * 1.1) * 18;
          ctx.beginPath();
          ctx.moveTo(W * 0.08 + wxOff, wy);
          ctx.lineTo(W * 0.92 + wxOff, wy);
          ctx.stroke();
        }
        ctx.restore();

        // Bass-triggered raindrops + expanding water-ripple rings
        if (bass > 0.43 && lastBassPulse <= 0.43) {
          ripples.push({
            x: 0.2 + ((Math.sin(songTime * 19.3) + 1) * 0.3),
            y: 0.61 + ((Math.cos(songTime * 13.7) + 1) * 0.16),
            age: 0,
            maxAge: 2.1,
            gold: false,
          });
          if (ripples.length > 36) ripples.shift();
        }
        lastBassPulse = bass;

        var activeWordIdxPreview = Math.min(Math.max(0, (curLine.words || []).length - 1), Math.floor(lineProgress * Math.max(1, (curLine.words || []).length)));
        var aWordKey = lineIdx + ':' + activeWordIdxPreview;
        if (aWordKey !== lastAlleppeyKey) {
          lastAlleppeyKey = aWordKey;
          var wCount = Math.max(1, (curLine.words || []).length);
          var wNormX = wCount > 1 ? 0.25 + (activeWordIdxPreview / (wCount - 1)) * 0.5 : 0.5;
          ripples.push({ x: wNormX, y: 0.62, age: 0, maxAge: 1.6, gold: true });
          if (ripples.length > 36) ripples.shift();
        }

        ctx.save();
        for (var rp = ripples.length - 1; rp >= 0; rp--) {
          var rObj = ripples[rp];
          rObj.age += dt;
          if (rObj.age >= rObj.maxAge) {
            rObj.age = 0;
            rObj.x = 0.12 + ((rp * 53 + songTime * 11) % 76) / 100;
            rObj.y = 0.60 + ((rp * 29 + songTime * 7) % 34) / 100;
            rObj.gold = rp % 4 === 0;
          }
          var p01 = rObj.age / rObj.maxAge;
          var radX = (rObj.gold ? 54 : 38) * p01;
          var radY = radX * 0.32;
          var rAlp = (1 - p01) * (rObj.gold ? 0.72 : 0.42);
          ctx.strokeStyle = rObj.gold
            ? 'rgba(253, 230, 138, ' + rAlp.toFixed(3) + ')'
            : 'rgba(110, 231, 183, ' + rAlp.toFixed(3) + ')';
          ctx.lineWidth = rObj.gold ? 2.0 : 1.3;
          ctx.beginPath();
          ctx.ellipse(rObj.x * W, rObj.y * H, Math.max(2, radX), Math.max(1, radY), 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Monsoon raindrop streaks
        ctx.strokeStyle = 'rgba(167, 243, 208, 0.26)';
        ctx.lineWidth = 1;
        for (var dr = 0; dr < 24; dr++) {
          var rx = ((dr * 79 + songTime * 28) % (W + 40)) - 20;
          var ry = ((dr * 113 + songTime * (260 + (dr % 4) * 40)) % horizonY);
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 4, ry + 14);
          ctx.stroke();
        }
        ctx.restore();

        // Floating oil-lanterns bobbing on water physics + golden fireflies
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (var ln = 0; ln < 9; ln++) {
          var lx = W * (0.1 + ln * 0.1) + Math.sin(songTime * 0.55 + ln) * 14;
          var ly = H * (0.68 + ((ln * 17) % 24) / 100) + Math.sin(songTime * 2.1 + ln * 1.3) * 3.5;
          var lGlow = ctx.createRadialGradient(lx, ly - 3, 1, lx, ly - 3, 16 + bass * 8);
          lGlow.addColorStop(0, 'rgba(254, 240, 138, 0.92)');
          lGlow.addColorStop(0.38, 'rgba(245, 158, 11, 0.35)');
          lGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
          ctx.fillStyle = lGlow;
          ctx.beginPath();
          ctx.arc(lx, ly - 3, 22, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fde68a';
          ctx.beginPath();
          ctx.arc(lx, ly - 2, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
        for (var ff = 0; ff < 18; ff++) {
          var ffx = ((ff * 61 + songTime * (12 + (ff % 3) * 4)) % (W + 20)) - 10;
          var ffy = H * (0.28 + ((ff * 23) % 58) / 100) + Math.sin(songTime * 1.8 + ff) * 10;
          var fAlpha = 0.35 + 0.5 * Math.sin(songTime * 4.2 + ff * 1.7);
          ctx.fillStyle = 'rgba(253, 230, 138, ' + Math.max(0.08, fAlpha).toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(ffx, ffy, 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (mode === 'hanabi') {
        // Hanabi night festival fireworks bursts synced to songTime & bass peaks
        var hSky = ctx.createLinearGradient(0, 0, 0, H);
        hSky.addColorStop(0, '#040614');
        hSky.addColorStop(0.75, '#0b1029');
        hSky.addColorStop(1, '#12183a');
        ctx.fillStyle = hSky;
        ctx.fillRect(0, 0, W, H);

        var hWordIdx = Math.min(Math.max(0, (curLine.words || []).length - 1), Math.floor(lineProgress * Math.max(1, (curLine.words || []).length)));
        var hKey = lineIdx + ':' + hWordIdx;
        if (hKey !== lastHanabiKey || hanabiShells.length < 3) {
          lastHanabiKey = hKey;
          var paletteCols = ['#fde68a', '#34d399', '#a78bfa', '#f472b6', '#38bdf8'];
          hanabiShells.push({
            x: 0.14 + ((songTime * 0.37 + hanabiShells.length * 0.31) % 0.72),
            y: 0.14 + ((hanabiShells.length * 0.13) % 0.18),
            age: 0,
            maxAge: 2.0,
            col: paletteCols[hanabiShells.length % paletteCols.length],
            rays: 24 + (hanabiShells.length % 3) * 6,
          });
          if (hanabiShells.length > 7) hanabiShells.shift();
        }

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (var hs = hanabiShells.length - 1; hs >= 0; hs--) {
          var sh = hanabiShells[hs];
          sh.age += dt;
          if (sh.age >= sh.maxAge) {
            sh.age = 0;
            sh.x = 0.18 + ((hs * 0.23 + songTime * 0.13) % 0.64);
          }
          var u = sh.age / sh.maxAge;
          var ease = 1 - Math.pow(1 - u, 2.6);
          var cxH = sh.x * W;
          var cyH = sh.y * H + u * u * 26;
          var radH = ease * Math.min(W, H) * (0.21 + bass * 0.08);
          var fade = Math.max(0, 1 - Math.pow(u, 1.5));
          ctx.strokeStyle = sh.col;
          for (var ray = 0; ray < sh.rays; ray++) {
            var ra = (ray / sh.rays) * Math.PI * 2 + hs * 0.4;
            var rInH = radH * 0.35;
            ctx.globalAlpha = fade * 0.72;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(cxH + Math.cos(ra) * rInH, cyH + Math.sin(ra) * rInH);
            ctx.lineTo(cxH + Math.cos(ra) * radH, cyH + Math.sin(ra) * radH);
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.globalAlpha = fade * 0.9;
            ctx.beginPath();
            ctx.arc(cxH + Math.cos(ra) * radH, cyH + Math.sin(ra) * radH, 1.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      } else if (mode === 'sonnet') {
        // Editorial Sonnet poetic book-page substrate with warm candle bokeh & filigree frame
        var sBg = ctx.createRadialGradient(W * 0.5, H * 0.42, 20, W * 0.5, H * 0.5, Math.max(W, H) * 0.68);
        sBg.addColorStop(0, '#18141c');
        sBg.addColorStop(0.55, '#0e0c13');
        sBg.addColorStop(1, '#06050a');
        ctx.fillStyle = sBg;
        ctx.fillRect(0, 0, W, H);

        // Warm editorial vignette halo reacting gently to vocal loudness
        var sGlow = ctx.createRadialGradient(W * 0.5, H * 0.47, 12, W * 0.5, H * 0.47, W * 0.42);
        sGlow.addColorStop(0, 'rgba(253, 230, 138, ' + (0.08 + energy * 0.14).toFixed(3) + ')');
        sGlow.addColorStop(1, 'rgba(253, 230, 138, 0)');
        ctx.fillStyle = sGlow;
        ctx.fillRect(0, 0, W, H);

        // Editorial double hairline margin frame
        ctx.save();
        ctx.strokeStyle = 'rgba(253, 230, 138, 0.24)';
        ctx.lineWidth = 1;
        ctx.strokeRect(22, 34, W - 44, H - 68);
        ctx.strokeStyle = 'rgba(253, 230, 138, 0.10)';
        ctx.strokeRect(28, 40, W - 56, H - 80);
        // Subtle stanza divider rule
        ctx.beginPath();
        ctx.moveTo(W * 0.32, H * 0.67);
        ctx.lineTo(W * 0.68, H * 0.67);
        ctx.stroke();
        ctx.restore();
      } else if (mode === 'nebbia') {
        var g1 = ctx.createRadialGradient(W * 0.3 + Math.sin(songTime) * 40, H * 0.4, 20, W * 0.4, H * 0.5, W * 0.65);
        g1.addColorStop(0, 'rgba(157, 78, 221, ' + (0.28 + bass * 0.35).toFixed(2) + ')');
        g1.addColorStop(1, 'rgba(5, 8, 20, 0)');
        ctx.fillStyle = g1;
        ctx.fillRect(0, 0, W, H);

        var g2 = ctx.createRadialGradient(W * 0.72, H * 0.58 + Math.cos(songTime * 0.8) * 30, 15, W * 0.7, H * 0.55, W * 0.5);
        g2.addColorStop(0, 'rgba(0, 245, 212, ' + (0.24 + energy * 0.35).toFixed(2) + ')');
        g2.addColorStop(1, 'rgba(5, 8, 20, 0)');
        ctx.fillStyle = g2;
        ctx.fillRect(0, 0, W, H);
      } else if (mode === 'ring') {
        var cx = W / 2;
        var cy = H * 0.48;
        var baseR = Math.min(W, H) * (0.26 + bass * 0.05);
        ctx.save();
        for (var r = 0; r < 32; r++) {
          var a = (r / 32) * Math.PI * 2 + songTime * 0.35;
          var amp = (freqData[r] / 255) * 42;
          ctx.strokeStyle = r % 2 === 0 ? pal.accent : pal.trail;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * baseR, cy + Math.sin(a) * baseR);
          ctx.lineTo(cx + Math.cos(a) * (baseR + amp + 6), cy + Math.sin(a) * (baseR + amp + 6));
          ctx.stroke();
        }
        ctx.restore();
      } else {
        // Classic spectrum horizon bars
        var barCount = 32;
        var gap = W / barCount;
        ctx.save();
        for (var sb = 0; sb < barCount; sb++) {
          var mag = freqData[sb % freqData.length] / 255;
          var bh = Math.max(4, mag * H * 0.16);
          ctx.fillStyle = sb % 3 === 0 ? pal.trail : pal.accent;
          ctx.globalAlpha = 0.28;
          ctx.fillRect(sb * gap + 2, H - bh, Math.max(2, gap - 4), bh);
        }
        ctx.restore();
      }

      if (!(mode === 'kerala' && munnar3d)) {
      // Draw kinetic word-locked lyric line
      var words = curLine.words || [];
      var fontSize = Math.max(18, Math.min(34, Math.round(W * 0.044)));
      var lineFont = (mode === 'kerala' || mode === 'alleppey' || mode === 'sonnet')
        ? '"Cormorant Garamond", "Malayalam", "Plus Jakarta Sans", Georgia, serif'
        : '"Space Grotesk", "Plus Jakarta Sans", sans-serif';
      ctx.font = (mode === 'sonnet' ? '600 italic ' : '800 ') + fontSize + 'px ' + lineFont;
      ctx.textBaseline = 'middle';
      var totalWidth = 0;
      var spaceW = ctx.measureText(' ').width;
      var wordWidths = words.map(function (w) {
        var width = ctx.measureText(w).width;
        totalWidth += width;
        return width;
      });
      totalWidth += Math.max(0, words.length - 1) * spaceW;

      var fitScale = totalWidth > W - 48 && totalWidth > 0 ? Math.max(0.45, (W - 48) / totalWidth) : 1;
      if (fitScale < 1) {
        fontSize = Math.max(12, Math.floor(fontSize * fitScale));
        ctx.font = (mode === 'sonnet' ? '600 italic ' : '800 ') + fontSize + 'px ' + lineFont;
        spaceW = ctx.measureText(' ').width;
        totalWidth = 0;
        wordWidths = words.map(function (w) {
          var width = ctx.measureText(w).width;
          totalWidth += width;
          return width;
        });
        totalWidth += Math.max(0, words.length - 1) * spaceW;
      }

      var xCursor = Math.max(24, (W - totalWidth) / 2);
      var yMid = mode === 'alleppey' ? H * 0.44 : H * 0.47;
      var activeWordIdx = Math.min(Math.max(0, words.length - 1), Math.floor(lineProgress * Math.max(1, words.length)));

      // Verci Constellation Line-Star anchors for Kerala Munnar
      if (mode === 'kerala' && words.length > 0) {
        var starPts = [];
        var cWalk = xCursor;
        for (var wi = 0; wi < words.length; wi++) {
          var cxW = cWalk + wordWidths[wi] * 0.5;
          var archY = yMid + Math.sin(wi * 1.2) * 8 + fontSize * 0.78;
          starPts.push({ x: cxW, y: archY });
          cWalk += wordWidths[wi] + spaceW;
        }
        ctx.save();
        ctx.strokeStyle = 'rgba(110, 231, 183, 0.28)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        starPts.forEach(function (sp, idx) {
          if (idx === 0) ctx.moveTo(sp.x, sp.y);
          else ctx.quadraticCurveTo((starPts[idx - 1].x + sp.x) * 0.5, (starPts[idx - 1].y + sp.y) * 0.5 + 8, sp.x, sp.y);
        });
        ctx.stroke();

        // Lit active Star-Line progression & 4-point starburst nodes
        ctx.strokeStyle = '#fde68a';
        ctx.shadowColor = '#a78bfa';
        ctx.shadowBlur = 10;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (var si = 0; si <= activeWordIdx; si++) {
          var pt = starPts[si];
          if (si === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.quadraticCurveTo((starPts[si - 1].x + pt.x) * 0.5, (starPts[si - 1].y + pt.y) * 0.5 + 8, pt.x, pt.y);
        }
        ctx.stroke();

        starPts.forEach(function (pt, idx) {
          var isCur = idx === activeWordIdx;
          var isLit = idx <= activeWordIdx;
          var rStar = isCur ? (7.5 + bass * 4) : (isLit ? 4.5 : 2.8);
          ctx.fillStyle = isCur ? '#fde68a' : (isLit ? '#6ee7b7' : 'rgba(196,181,253,0.45)');
          ctx.beginPath();
          ctx.moveTo(pt.x - rStar, pt.y);
          ctx.lineTo(pt.x - 1.5, pt.y - 1.5);
          ctx.lineTo(pt.x, pt.y - rStar);
          ctx.lineTo(pt.x + 1.5, pt.y - 1.5);
          ctx.lineTo(pt.x + rStar, pt.y);
          ctx.lineTo(pt.x + 1.5, pt.y + 1.5);
          ctx.lineTo(pt.x, pt.y + rStar);
          ctx.lineTo(pt.x - 1.5, pt.y + 1.5);
          ctx.closePath();
          ctx.fill();
        });
        ctx.restore();
      }

      words.forEach(function (w, idx) {
        var isCurrent = idx === activeWordIdx;
        var isDone = idx < activeWordIdx;
        var curveOffset = mode === 'kerala'
          ? Math.sin(idx * 1.2) * 8 - (isCurrent ? 6 + bass * 6 : 0)
          : (mode === 'alleppey' ? Math.sin(songTime * 1.6 + idx * 0.9) * 3.5 - (isCurrent ? 5 + bass * 4 : 0) : 0);
        var yWord = yMid + curveOffset;
        ctx.save();
        if (mode === 'alleppey') {
          // Mirror reflection on emerald backwater ripples below the floating lantern words
          ctx.save();
          ctx.translate(xCursor + wordWidths[idx] * 0.5, H * 0.63 + Math.sin(songTime * 3 + idx) * 2.5);
          ctx.scale(1, -0.58);
          ctx.globalAlpha = isCurrent ? 0.34 : 0.12;
          ctx.fillStyle = isCurrent ? '#fde68a' : '#6ee7b7';
          ctx.fillText(w, -wordWidths[idx] * 0.5, 0);
          ctx.restore();
        }
        if (mode === 'kerala' && isCurrent) {
          ctx.translate(xCursor + wordWidths[idx] * 0.5, yWord);
          ctx.rotate(Math.sin(songTime * 4 + idx) * 0.04);
          ctx.scale(1.14, 1.14);
          ctx.fillStyle = '#7c3aed';
          ctx.fillText(w, -wordWidths[idx] * 0.5 + 2.5, 2.5);
          ctx.fillStyle = '#fde68a';
          ctx.shadowColor = '#a78bfa';
          ctx.shadowBlur = 18;
          ctx.fillText(w, -wordWidths[idx] * 0.5, 0);
        } else {
          ctx.globalAlpha = isCurrent ? 1 : (isDone ? 0.88 : (mode === 'sonnet' ? 0.46 : 0.38));
          if (mode === 'alleppey') {
            ctx.fillStyle = isCurrent ? '#fde68a' : (isDone ? '#a7f3d0' : '#d1fae5');
            ctx.shadowColor = isCurrent ? '#f59e0b' : 'transparent';
            ctx.shadowBlur = isCurrent ? 20 : 0;
          } else if (mode === 'sonnet') {
            ctx.fillStyle = isCurrent ? '#fde68a' : (isDone ? '#f5efe6' : '#c9c2d1');
            ctx.shadowColor = isCurrent ? 'rgba(253, 230, 138, 0.5)' : 'transparent';
            ctx.shadowBlur = isCurrent ? 14 : 0;
          } else if (mode === 'hanabi') {
            ctx.fillStyle = isCurrent ? '#fef08a' : (isDone ? '#6ee7b7' : '#e0f2fe');
            ctx.shadowColor = isCurrent ? '#f472b6' : 'transparent';
            ctx.shadowBlur = isCurrent ? 18 : 0;
          } else {
            ctx.fillStyle = mode === 'kerala' ? (isDone ? '#6ee7b7' : '#ecfdf5') : (isCurrent ? pal.accent : pal.fg);
            ctx.shadowColor = isCurrent ? pal.accent : 'transparent';
            ctx.shadowBlur = isCurrent ? 16 : 0;
          }
          ctx.fillText(w, xCursor, yWord);
        }
        ctx.restore();
        xCursor += wordWidths[idx] + spaceW;
      });
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;

      if (nextLine && nextLine.text !== curLine.text) {
        ctx.font = '500 13px "Plus Jakarta Sans", Inter, sans-serif';
        ctx.fillStyle = pal.sub;
        ctx.textAlign = 'center';
        var nextY = mode === 'alleppey' ? H * 0.88 : yMid + fontSize * (mode === 'kerala' || mode === 'sonnet' ? 1.65 : 1.15);
        ctx.fillText(nextLine.text, W / 2, nextY);
        ctx.textAlign = 'left';
      }
      }

      // Scenic stage telemetry HUD (Munnar / Alleppey / Hanabi / Sonnet)
      if (mode === 'kerala' || mode === 'alleppey' || mode === 'hanabi' || mode === 'sonnet') {
        var mm = String(Math.floor(songTime / 60)).padStart(2, '0');
        var ss = String(Math.floor(songTime % 60)).padStart(2, '0');
        var ff = String(Math.floor((songTime * 30) % 30)).padStart(2, '0');
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.fillStyle = mode === 'alleppey' ? '#fbbf24' : (mode === 'hanabi' ? '#f472b6' : (mode === 'sonnet' ? '#fde68a' : '#34d399'));
        ctx.fillRect(16, 16, 7, 7);
        ctx.fillStyle = mode === 'sonnet' ? '#fef3c7' : '#a7f3d0';
        var hudPrefix = mode === 'alleppey'
          ? 'ALLEPPEY // BACKWATERS  CH-19  '
          : (mode === 'hanabi' ? 'HANABI // PYRO STAGE  CH-18  ' : (mode === 'sonnet' ? 'SONNET // VERSE FOLIO  CH-17  ' : 'KERALA // MUNNAR  CH-20  '));
        ctx.fillText(hudPrefix + mm + ':' + ss + ':' + ff, 30, 20);
        var dbVal = Math.round(-46 + Math.max(0.05, energy) * 44);
        ctx.textAlign = 'right';
        ctx.fillText((externalLoaded ? 'LOCAL AUDIO' : (synthPlaying ? 'WEBAUDIO SYNTH' : 'PREVIEW')) + ' · ' + dbVal + ' dB', W - 16, 20);
        ctx.textAlign = 'left';
      }

      if (!reduced || synthPlaying || (externalAudio && !externalAudio.paused)) {
        if (!rafScheduled) {
          rafScheduled = true;
          requestAnimationFrame(drawFrame);
        }
      }
    }
    function scheduleFrame() {
      if (!rafScheduled) {
        rafScheduled = true;
        requestAnimationFrame(drawFrame);
      }
    }
    resize();
    scheduleFrame();

    return {
      setMode: function (m) { mode = m; scheduleFrame(); },
      setPalette: function (p) { palette = p; scheduleFrame(); },
      setLrcText: function (txt) {
        var trimmed = (txt || '').trim();
        lines = trimmed ? parseLrc(trimmed) : [];
        scheduleFrame();
      },
      kick: scheduleFrame
    };
  }

  /* Mount Hero Live Stage */
  var heroStage = mountStage({ canvasSelector: '#heroVisCanvas', defaultMode: 'kerala', defaultPalette: 'rgb' });
  if (heroStage) {
    $$('[data-hero-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        $$('[data-hero-mode]').forEach(function (b) { b.classList.toggle('active', b === btn); });
        heroStage.setMode(btn.getAttribute('data-hero-mode'));
      });
    });
    $$('[data-hero-pal]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        $$('[data-hero-pal]').forEach(function (b) { b.classList.toggle('active', b === btn); });
        heroStage.setPalette(btn.getAttribute('data-hero-pal'));
      });
    });
    var heroAudioBtn = $('#heroPlayBtn');
    if (heroAudioBtn) {
      heroAudioBtn.addEventListener('click', function () { toggleDemoSynth(heroAudioBtn); });
    }
  }

  /* Mount Full Studio Page (music.html) */
  var studioStage = mountStage({ canvasSelector: '#studioCanvas', defaultMode: 'kerala', defaultPalette: 'rgb' });
  if (studioStage) {
    $$('[data-studio-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        $$('[data-studio-mode]').forEach(function (b) { b.classList.toggle('active', b === btn); });
        studioStage.setMode(btn.getAttribute('data-studio-mode'));
      });
    });
    $$('[data-studio-pal]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        $$('[data-studio-pal]').forEach(function (b) { b.classList.toggle('active', b === btn); });
        studioStage.setPalette(btn.getAttribute('data-studio-pal'));
      });
    });
    var studioPlayBtn = $('#studioPlayBtn');
    if (studioPlayBtn) {
      studioPlayBtn.addEventListener('click', function () { toggleDemoSynth(studioPlayBtn); });
    }
    var externalObjectUrl = null;
    var lrcLoadSeq = 0;
    var lrcEditor = $('#studioLrcEditor');
    var audioInput = $('#studioAudioInput');
    if (audioInput) {
      audioInput.addEventListener('change', function (e) {
        var file = e.target.files && e.target.files[0];
        if (!file) return;
        if (synthPlaying) toggleDemoSynth(studioPlayBtn);
        if (!externalAudio) {
          externalAudio = new Audio();
          externalAudio.crossOrigin = 'anonymous';
          externalAudio.addEventListener('ended', function () {
            if (studioPlayBtn) studioPlayBtn.textContent = '▶ PLAY TRACK';
          });
        }
        if (externalObjectUrl) {
          URL.revokeObjectURL(externalObjectUrl);
        }
        externalObjectUrl = URL.createObjectURL(file);
        externalAudio.src = externalObjectUrl;
        var ctx = ensureAudio();
        if (ctx && analyser && !externalSource) {
          externalSource = ctx.createMediaElementSource(externalAudio);
          externalSource.connect(analyser);
        }
        var p = externalAudio.play();
        if (p && typeof p.then === 'function') {
          p.then(function () {
            externalLoaded = true;
            if (studioPlayBtn) studioPlayBtn.textContent = '■ PAUSE TRACK';
            studioStage.kick();
          }).catch(function () {
            externalLoaded = false;
            if (studioPlayBtn) studioPlayBtn.textContent = '▶ PLAY TRACK';
          });
        } else {
          externalLoaded = true;
        }
        var label = $('#studioTrackLabel');
        if (label) label.textContent = file.name;
      });
    }
    var lrcInput = $('#studioLrcInput');
    if (lrcInput) {
      lrcInput.addEventListener('change', function (e) {
        var file = e.target.files && e.target.files[0];
        if (!file) return;
        var seq = ++lrcLoadSeq;
        file.text().then(function (txt) {
          if (seq !== lrcLoadSeq) return;
          if (lrcEditor) lrcEditor.value = txt;
          studioStage.setLrcText(txt);
        });
      });
    }
    if (lrcEditor) {
      lrcEditor.value = DEFAULT_LRC;
      lrcEditor.addEventListener('input', function () {
        lrcLoadSeq += 1;
        studioStage.setLrcText(lrcEditor.value);
      });
    }
  }

  /* Interactive Android Always-On Display (AOD) Simulator */
  var aodSim = $('#aodSimPhone');
  if (aodSim) {
    var aodClock = $('#aodClock');
    var aodOrbitBox = $('#aodOrbitBox');
    var aodOrbitStatus = $('#aodOrbitStatus');
    var aodLyric = $('#aodSimLyric');
    var aodLines = [
      'Lanterns drift on emerald Alleppey waters',
      'Silver mist drifts across Munnar hills',
      'Pure #000000 OLED canvas (<10% pixel duty)',
      'Lissajous anti-burn-in pixel orbit active'
    ];
    var aodIdx = 0;

    function tickAodClock() {
      var now = new Date();
      if (aodClock) {
        aodClock.textContent = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
      }
    }
    tickAodClock();
    setInterval(tickAodClock, 5000);

    if (!reduced) {
      setInterval(function () {
        aodIdx = (aodIdx + 1) % aodLines.length;
        if (aodLyric) aodLyric.textContent = aodLines[aodIdx];
        var angle = aodIdx * 1.4;
        var dx = Math.round(Math.sin(angle) * 5);
        var dy = Math.round(Math.cos(angle * 1.5) * 4);
        if (aodOrbitBox) aodOrbitBox.style.transform = 'translate(' + dx + 'px, ' + dy + 'px)';
        if (aodOrbitStatus) aodOrbitStatus.textContent = 'ORBIT DRIFT (' + (dx >= 0 ? '+' : '') + dx + 'px, ' + (dy >= 0 ? '+' : '') + dy + 'px)';
      }, 2800);
    }

    $$('[data-aod-face]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var face = btn.getAttribute('data-aod-face');
        aodSim.setAttribute('data-aod-face', face);
        $$('[data-aod-face]').forEach(function (b) { b.classList.toggle('active', b === btn); });
      });
    });

    var proxBtn = $('#aodProxToggle');
    if (proxBtn) {
      proxBtn.addEventListener('click', function () {
        var blocked = aodSim.classList.toggle('pocket-blocked');
        proxBtn.classList.toggle('active', blocked);
        proxBtn.textContent = blocked ? 'POCKET PROXIMITY: SCREEN OFF' : 'TEST POCKET SENSOR DIM';
      });
    }
  }
})();
