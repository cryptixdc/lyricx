/* LyricXY Browser Studio & Interactive AOD Simulator — Real WebAudio FFT + LRC Parser + Canvas Engines */
(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var DEFAULT_LRC = [
    '[00:00.00]Silver mist drifts across Kerala Munnar tea hills',
    '[00:03.20]Every syllable locks into the transient wave',
    '[00:06.50]Twenty two visual engines synced alongside Hanabi',
    '[00:09.80]Kerala Munnar · Hanabi · Neon · Fisheye TV · OLED AOD',
    '[00:13.20]Rebuilt as LyricXY for Desktop Hi-Fi & Android',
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
    var mode = config.defaultMode || 'crt';
    var palette = config.defaultPalette || 'rgb';
    var clockSec = 0;
    var lastNow = performance.now();
    var freqData = new Uint8Array(64);

    var stageW = 640;
    var stageH = 360;
    var rafScheduled = false;

    function resize() {
      var rect = canvas.getBoundingClientRect();
      stageW = rect.width || 640;
      stageH = rect.height || 360;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(320, Math.round(stageW * dpr));
      canvas.height = Math.max(200, Math.round(stageH * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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

      // Clear background per visualizer style
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, W, H);

      if (mode === 'kerala') {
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
      } else if (mode === 'neon') {
        var nCx = W * 0.5;
        var nCy = H * 0.46;
        var neonAura = ctx.createRadialGradient(nCx, nCy, 16, nCx, nCy, Math.max(W, H) * 0.56);
        neonAura.addColorStop(0, 'rgba(0, 245, 212, ' + (0.16 + bass * 0.24).toFixed(2) + ')');
        neonAura.addColorStop(0.55, 'rgba(255, 42, 133, ' + (0.10 + energy * 0.16).toFixed(2) + ')');
        neonAura.addColorStop(1, 'rgba(4, 6, 14, 0)');
        ctx.fillStyle = neonAura;
        ctx.fillRect(0, 0, W, H);

        // Sweeping 2D laser beams + bottom spectrum rails
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (var side = 0; side < 2; side++) {
          var ox = side === 0 ? W * 0.08 : W * 0.92;
          var oy = H * 0.96;
          for (var lb = 0; lb < 4; lb++) {
            var phi = songTime * (0.8 + lb * 0.15) + side * 1.9 + lb * 0.8;
            var ang = side === 0 ? (-Math.PI * 0.4 + Math.sin(phi) * 0.34) : (-Math.PI * 0.6 + Math.sin(phi) * 0.34);
            var reach = Math.hypot(W, H);
            ctx.strokeStyle = lb % 2 === 0 ? '#00f5d4' : '#ff2a85';
            ctx.globalAlpha = 0.09 + bass * 0.16;
            ctx.lineWidth = 1.6 + bass * 1.5;
            ctx.beginPath();
            ctx.moveTo(ox, oy);
            ctx.lineTo(ox + Math.cos(ang) * reach, oy + Math.sin(ang) * reach);
            ctx.stroke();
          }
        }
        var nBars = 24;
        var nStep = (W * 0.72) / nBars;
        var nStart = W * 0.14;
        for (var nb = 0; nb < nBars; nb++) {
          var nMag = freqData[nb % freqData.length] / 255;
          var nBh = Math.max(4, nMag * H * 0.14);
          ctx.fillStyle = nb % 2 === 0 ? '#00f5d4' : '#ff2a85';
          ctx.globalAlpha = 0.45 + nMag * 0.4;
          ctx.fillRect(nStart + nb * nStep + 2, H * 0.88 - nBh, Math.max(3, nStep - 5), nBh);
        }
        ctx.restore();
      } else if (mode === 'fisheye') {
        var fCx = W / 2;
        var fCy = H / 2;
        var rad = Math.min(W, H) * 0.44;
        var glow = ctx.createRadialGradient(fCx, fCy, 12, fCx, fCy, rad * 1.18);
        glow.addColorStop(0, 'rgba(56, 189, 248, ' + (0.22 + bass * 0.25).toFixed(2) + ')');
        glow.addColorStop(0.65, 'rgba(255, 60, 172, ' + (0.08 + energy * 0.14).toFixed(2) + ')');
        glow.addColorStop(1, 'rgba(4, 6, 14, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, W, H);

        // Convex reticle rings + rotating optic ticks
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
        ctx.lineWidth = 1.2;
        for (var ring = 1; ring <= 3; ring++) {
          ctx.beginPath();
          ctx.arc(fCx, fCy, rad * (0.34 + ring * 0.24), 0, Math.PI * 2);
          ctx.stroke();
        }
        // Curved stereo VU equalizer bars along lower lens horizon
        for (var fb = 0; fb < 32; fb++) {
          var theta = Math.PI * (0.16 + (fb / 31) * 0.68);
          var fMag = freqData[fb % freqData.length] / 255;
          var rIn = rad * 0.84;
          var rOut = rIn + 6 + fMag * rad * 0.28;
          ctx.strokeStyle = fb % 2 === 0 ? pal.accent : pal.trail;
          ctx.globalAlpha = 0.65;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(fCx + Math.cos(theta) * rIn, fCy + Math.sin(theta) * rIn * 0.72);
          ctx.lineTo(fCx + Math.cos(theta) * rOut, fCy + Math.sin(theta) * rOut * 0.72);
          ctx.stroke();
        }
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
        // Retro CRT / Classic spectrum horizon bars
        var barCount = 32;
        var gap = W / barCount;
        ctx.save();
        for (var sb = 0; sb < barCount; sb++) {
          var mag = freqData[sb % freqData.length] / 255;
          var bh = Math.max(4, mag * H * (mode === 'classic' ? 0.16 : 0.24));
          ctx.fillStyle = sb % 3 === 0 ? pal.trail : pal.accent;
          ctx.globalAlpha = mode === 'classic' ? 0.25 : 0.45;
          ctx.fillRect(sb * gap + 2, H - bh, Math.max(2, gap - 4), bh);
        }
        ctx.restore();
      }

      // Draw kinetic word-locked lyric line
      var words = curLine.words || [];
      var fontSize = Math.max(18, Math.min(34, Math.round(W * 0.044)));
      ctx.font = '800 ' + fontSize + 'px Orbitron, sans-serif';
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
        ctx.font = '800 ' + fontSize + 'px Orbitron, sans-serif';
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
      var yMid = H * 0.47;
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
        var dxCenter = (xCursor + wordWidths[idx] * 0.5 - W * 0.5) / Math.max(1, W * 0.5);
        var curveOffset = mode === 'fisheye' ? dxCenter * dxCenter * 18 : (mode === 'kerala' ? Math.sin(idx * 1.2) * 8 - (isCurrent ? 6 + bass * 6 : 0) : 0);
        var yWord = yMid + curveOffset + (isCurrent && mode === 'fisheye' ? Math.sin(songTime * 11) * (2 + bass * 4) : 0);
        ctx.save();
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
          if (isCurrent && (mode === 'crt' || mode === 'fisheye')) {
            ctx.fillStyle = pal.trail;
            ctx.globalAlpha = 0.72;
            ctx.fillText(w, xCursor - (mode === 'fisheye' ? 3.5 : 2), yWord);
            ctx.fillStyle = pal.accent;
            ctx.fillText(w, xCursor + (mode === 'fisheye' ? 3.5 : 2), yWord);
          }
          ctx.globalAlpha = isCurrent ? 1 : (isDone ? 0.88 : 0.38);
          ctx.fillStyle = mode === 'kerala' ? (isDone ? '#6ee7b7' : '#ecfdf5') : (isCurrent ? pal.accent : pal.fg);
          ctx.shadowColor = isCurrent ? pal.accent : 'transparent';
          ctx.shadowBlur = isCurrent ? 16 : 0;
          ctx.fillText(w, xCursor, yWord);
        }
        ctx.restore();
        xCursor += wordWidths[idx] + spaceW;
      });
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;

      if (nextLine && nextLine.text !== curLine.text) {
        ctx.font = '500 13px Inter, sans-serif';
        ctx.fillStyle = pal.sub;
        ctx.textAlign = 'center';
        ctx.fillText(nextLine.text, W / 2, yMid + fontSize * (mode === 'kerala' ? 1.65 : 1.15));
        ctx.textAlign = 'left';
      }

      // Retro CRT / Fisheye TV / Neon / Kerala Munnar HUD
      if (mode === 'crt' || mode === 'fisheye' || mode === 'neon' || mode === 'kerala') {
        if (mode !== 'neon' && mode !== 'kerala') {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
          for (var sy = 0; sy < H; sy += 4) {
            ctx.fillRect(0, sy, W, 1);
          }
        }
        var mm = String(Math.floor(songTime / 60)).padStart(2, '0');
        var ss = String(Math.floor(songTime % 60)).padStart(2, '0');
        var ff = String(Math.floor((songTime * 30) % 30)).padStart(2, '0');
        ctx.font = '700 11px Orbitron, monospace';
        ctx.fillStyle = mode === 'kerala' ? '#34d399' : (mode === 'neon' ? '#00f5d4' : (mode === 'fisheye' ? pal.trail : '#ff3cac'));
        ctx.fillRect(16, 16, 7, 7);
        ctx.fillStyle = mode === 'kerala' ? '#a7f3d0' : (mode === 'neon' ? '#ffffff' : pal.accent);
        var hudPrefix = mode === 'kerala'
          ? 'KERALA // MUNNAR  CH-22  '
          : (mode === 'neon' ? 'NEON TUBE  //  LIVE  ' : (mode === 'fisheye' ? 'LIVE  CH-07  OPTIC  ' : 'REC  CH-04  '));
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
      'Every syllable locks on the transient beat',
      'Pure #000000 OLED canvas (<10% pixel duty)',
      'Lissajous anti-burn-in pixel orbit active',
      'Proximity pocket shield saves battery'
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
