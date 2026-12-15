/* LYRICXY v1.5.0 — Hero Embedded 32-Bar Munnar Spectrum + Lazy 2D Background Fallback */
(function () {
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var bgCtx = null;
  var W = 0, H = 0, dpr = 1;

  var vuCanvas = document.getElementById('vuCanvas');
  var vuCtx = vuCanvas ? vuCanvas.getContext('2d') : null;
  var vuW = 0, vuH = 0;

  function currentFallbackBg() {
    var el = document.getElementById('retroBg');
    return el && el.getAttribute('data-fallback2d') === '1' ? el : null;
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var fb = currentFallbackBg();
    if (fb) {
      if (!bgCtx) bgCtx = fb.getContext('2d');
      if (bgCtx) {
        W = window.innerWidth; H = window.innerHeight;
        fb.width = Math.round(W * dpr); fb.height = Math.round(H * dpr);
        bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }
    if (vuCanvas && vuCtx) {
      var rect = vuCanvas.getBoundingClientRect();
      vuW = Math.max(240, rect.width || 420);
      vuH = Math.max(36, rect.height || 46);
      vuCanvas.width = Math.round(vuW * dpr);
      vuCanvas.height = Math.round(vuH * dpr);
      vuCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }
  resize();
  window.addEventListener('resize', function () {
    resize();
    if (reduced) requestAnimationFrame(frame);
  });

  var bars = new Array(32).fill(0.2);

  function frame(now) {
    var fb = currentFallbackBg();
    if (!vuCanvas && !fb) return;

    if (!document.hidden) {
      var t = now * 0.001;
      var isLight = document.documentElement.getAttribute('data-theme') === 'light';

      if (fb) {
        if (!bgCtx) resize();
        if (bgCtx && W > 0 && H > 0) {
          bgCtx.clearRect(0, 0, W, H);
          bgCtx.fillStyle = isLight ? 'rgba(5,150,105,0.06)' : 'rgba(52,211,153,0.06)';
          bgCtx.fillRect(0, H * 0.7, W, H * 0.3);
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
    }

    if (!reduced) requestAnimationFrame(frame);
  }
  if (vuCanvas || currentFallbackBg()) requestAnimationFrame(frame);
})();
