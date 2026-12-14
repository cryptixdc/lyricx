/* LYRICXY v1.5.0 — Kerala Munnar Misty Hills, Fireflies, Attukad Shimmer & VU Deck */
(function () {
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* 1. Fullscreen Munnar Tea Hills, Contour Mist & Fireflies (#retroBg) */
  var bgCanvas = document.getElementById('retroBg');
  var bgCtx = bgCanvas ? bgCanvas.getContext('2d') : null;
  var W = 0;
  var H = 0;
  var dpr = 1;
  var ptrY = 0.5;

  var fireflies = [];
  for (var f = 0; f < 34; f++) {
    fireflies.push({
      x: (f * 0.6180339) % 1,
      y: 0.15 + ((f * 0.381966) % 0.78),
      r: 1.4 + (f % 4) * 0.6,
      phase: f * 1.13,
      speed: 0.008 + (f % 5) * 0.003,
      kurinji: f % 3 === 0,
    });
  }

  function resizeBg() {
    if (!bgCanvas || !bgCtx) return;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth;
    H = window.innerHeight;
    bgCanvas.width = Math.round(W * dpr);
    bgCanvas.height = Math.round(H * dpr);
    bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeBg();
  window.addEventListener('resize', resizeBg);
  window.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'touch' && H > 0) ptrY = e.clientY / H;
  }, { passive: true });

  /* 2. Hero Embedded 32-Bar Munnar Spectrum & Oscilloscope (#vuCanvas) */
  var vuCanvas = document.getElementById('vuCanvas');
  var vuCtx = vuCanvas ? vuCanvas.getContext('2d') : null;
  var vuW = 0;
  var vuH = 0;

  function resizeVu() {
    if (!vuCanvas || !vuCtx) return;
    var rect = vuCanvas.getBoundingClientRect();
    vuW = Math.max(240, rect.width || 420);
    vuH = Math.max(36, rect.height || 46);
    vuCanvas.width = Math.round(vuW * dpr);
    vuCanvas.height = Math.round(vuH * dpr);
    vuCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeVu();
  window.addEventListener('resize', resizeVu);

  var bars = new Array(32).fill(0.2);

  function frame(now) {
    if (document.hidden) {
      if (!reduced) requestAnimationFrame(frame);
      return;
    }
    var t = now * 0.001;
    var isLight = document.documentElement.getAttribute('data-theme') === 'light';

    if (bgCanvas && bgCtx && W > 0 && H > 0) {
      bgCtx.clearRect(0, 0, W, H);

      // Gentle drifting Munnar valley fog band
      var mistY = H * (0.42 + Math.sin(t * 0.22) * 0.08 + (ptrY - 0.5) * 0.04);
      var grad = bgCtx.createLinearGradient(0, mistY - 120, 0, mistY + 120);
      grad.addColorStop(0, 'transparent');
      grad.addColorStop(0.5, isLight ? 'rgba(5, 150, 105, 0.07)' : 'rgba(52, 211, 153, 0.07)');
      grad.addColorStop(1, 'transparent');
      bgCtx.fillStyle = grad;
      bgCtx.fillRect(0, mistY - 120, W, 240);

      // 3 layered Munnar tea-ridge contour waves + terraced lines
      var ridges = [
        { base: 0.68, amp: 24, freq: 0.0042, speed: 0.32, fill: isLight ? 'rgba(4, 120, 87, 0.06)' : 'rgba(13, 56, 39, 0.28)', line: isLight ? 'rgba(5, 150, 105, 0.16)' : 'rgba(110, 231, 183, 0.15)' },
        { base: 0.77, amp: 20, freq: 0.0054, speed: -0.45, fill: isLight ? 'rgba(4, 120, 87, 0.08)' : 'rgba(8, 38, 27, 0.38)', line: isLight ? 'rgba(109, 40, 217, 0.14)' : 'rgba(167, 139, 250, 0.14)' },
        { base: 0.87, amp: 16, freq: 0.0068, speed: 0.52, fill: isLight ? 'rgba(4, 95, 70, 0.10)' : 'rgba(4, 21, 15, 0.52)', line: isLight ? 'rgba(5, 150, 105, 0.20)' : 'rgba(52, 211, 153, 0.18)' },
      ];

      for (var w = 0; w < ridges.length; w++) {
        var rSpec = ridges[w];
        var baseY = H * (rSpec.base + (ptrY - 0.5) * 0.025 * (w + 1));
        bgCtx.beginPath();
        for (var x = 0; x <= W; x += 20) {
          var ry = baseY
            + Math.sin(x * rSpec.freq + t * rSpec.speed + w * 1.3) * rSpec.amp
            + Math.cos(x * rSpec.freq * 2.1 - t * 0.4) * (rSpec.amp * 0.36);
          if (x === 0) bgCtx.moveTo(x, ry);
          else bgCtx.lineTo(x, ry);
        }
        bgCtx.strokeStyle = rSpec.line;
        bgCtx.lineWidth = 1.4;
        bgCtx.stroke();

        bgCtx.lineTo(W, H);
        bgCtx.lineTo(0, H);
        bgCtx.closePath();
        bgCtx.fillStyle = rSpec.fill;
        bgCtx.fill();
      }

      // Attukad cliff shimmer vertical mist ribbon
      var wfX = W * 0.14;
      var wfGrad = bgCtx.createLinearGradient(wfX, H * 0.54, wfX, H * 0.88);
      wfGrad.addColorStop(0, 'transparent');
      wfGrad.addColorStop(0.4, isLight ? 'rgba(13, 148, 136, 0.12)' : 'rgba(110, 231, 183, 0.12)');
      wfGrad.addColorStop(1, 'transparent');
      bgCtx.fillStyle = wfGrad;
      bgCtx.fillRect(wfX - 6, H * 0.54, 12, H * 0.34);

      // Drifting golden fireflies & Neelakurinji pollen glints
      for (var fi = 0; fi < fireflies.length; fi++) {
        var ff = fireflies[fi];
        var fx = ((ff.x + t * ff.speed * (fi % 2 === 0 ? 1 : -0.6)) % 1 + 1) * W % W;
        var fy = H * ff.y + Math.sin(t * 1.4 + ff.phase) * 18;
        var alpha = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.4 + ff.phase));
        var col = ff.kurinji
          ? (isLight ? 'rgba(109, 40, 217,' : 'rgba(167, 139, 250,')
          : (isLight ? 'rgba(180, 83, 9,' : 'rgba(253, 230, 138,');
        bgCtx.beginPath();
        bgCtx.arc(fx, fy, ff.r * 2.2, 0, Math.PI * 2);
        bgCtx.fillStyle = col + (alpha * 0.25).toFixed(3) + ')';
        bgCtx.fill();
        bgCtx.beginPath();
        bgCtx.arc(fx, fy, ff.r, 0, Math.PI * 2);
        bgCtx.fillStyle = col + alpha.toFixed(3) + ')';
        bgCtx.fill();
      }
    }

    if (vuCanvas && vuCtx && vuW > 0 && vuH > 0) {
      vuCtx.clearRect(0, 0, vuW, vuH);
      var count = bars.length;
      var step = vuW / count;
      var beat = Math.pow(Math.max(0, Math.sin(t * 4.4)), 2) * 0.42;
      for (var i = 0; i < count; i++) {
        var target = 0.16 + 0.44 * Math.abs(Math.sin(t * 3.1 + i * 0.42)) + beat * (1 - i / (count * 1.4));
        bars[i] += (target - bars[i]) * 0.24;
        var h = Math.max(4, Math.min(vuH - 6, bars[i] * (vuH - 4)));
        var col = i > 23 ? '#a78bfa' : (i > 14 ? '#fde68a' : '#34d399');
        vuCtx.fillStyle = col;
        vuCtx.fillRect(i * step + 2, vuH - h - 3, Math.max(3, step - 4), h);
      }

      // Overlay continuous misty tea-horizon waveform across the spectrum bars
      vuCtx.strokeStyle = isLight ? '#047857' : '#ecfdf5';
      vuCtx.lineWidth = 1.5;
      vuCtx.beginPath();
      for (var px = 0; px <= vuW; px += 6) {
        var sy = vuH * 0.48 + Math.sin(px * 0.045 + t * 9.5) * (7 + beat * 16);
        if (px === 0) vuCtx.moveTo(px, sy);
        else vuCtx.lineTo(px, sy);
      }
      vuCtx.stroke();
    }

    if (!reduced) {
      requestAnimationFrame(frame);
    }
  }
  requestAnimationFrame(frame);
})();
