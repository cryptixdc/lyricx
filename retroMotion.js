/* LYRICX v1.3.0 — Pure 2D Retro Phosphor Background & Analog VU Oscilloscope */
(function () {
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* 1. Fullscreen 2D Horizontal Phosphor Wave & VHS Tracking Pulses */
  var bgCanvas = document.getElementById('retroBg');
  var bgCtx = bgCanvas ? bgCanvas.getContext('2d') : null;
  var W = 0;
  var H = 0;
  var dpr = 1;
  var ptrY = 0.5;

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

  /* 2. Hero Embedded 32-Bar LED VU Meter & Phosphor Oscilloscope (#vuCanvas) */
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
    var t = now * 0.001;
    var isLight = document.documentElement.getAttribute('data-theme') === 'light';

    if (bgCanvas && bgCtx && W > 0 && H > 0) {
      bgCtx.clearRect(0, 0, W, H);
      var sweepY = ((t * 58) % (H + 140)) - 70;
      var grad = bgCtx.createLinearGradient(0, sweepY - 36, 0, sweepY + 36);
      grad.addColorStop(0, 'transparent');
      grad.addColorStop(0.5, isLight ? 'rgba(0,125,143,0.06)' : 'rgba(0,245,212,0.06)');
      grad.addColorStop(1, 'transparent');
      bgCtx.fillStyle = grad;
      bgCtx.fillRect(0, sweepY - 36, W, 72);

      // Two subtle 2D phosphor horizon traces reacting purely in Y
      for (var w = 0; w < 2; w++) {
        bgCtx.strokeStyle = w === 0
          ? (isLight ? 'rgba(194,89,0,0.12)' : 'rgba(255,176,0,0.11)')
          : (isLight ? 'rgba(201,24,101,0.10)' : 'rgba(255,42,133,0.11)');
        bgCtx.lineWidth = 1.4;
        bgCtx.beginPath();
        var baseY = H * (0.28 + w * 0.44 + (ptrY - 0.5) * 0.06);
        for (var x = 0; x <= W; x += 18) {
          var y = baseY + Math.sin(x * 0.008 + t * (1.5 + w * 0.6)) * (16 + w * 8)
            + Math.cos(x * 0.021 - t * 2.1) * 7;
          if (x === 0) bgCtx.moveTo(x, y);
          else bgCtx.lineTo(x, y);
        }
        bgCtx.stroke();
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
        var col = i > 24 ? '#ff2a85' : (i > 15 ? '#ffb000' : '#00f5d4');
        vuCtx.fillStyle = col;
        vuCtx.fillRect(i * step + 2, vuH - h - 3, Math.max(3, step - 4), h);
      }

      // Overlay continuous 2D oscilloscope sine curve across the bars
      vuCtx.strokeStyle = isLight ? '#14161f' : '#ffffff';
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
