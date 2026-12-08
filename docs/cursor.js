/* LYRICX Custom Pointer Engine — Chaikin Corner-Cut Candlelight Ribbon & 2-Stage Spring Light */
(function () {
  var fine = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!fine || reduced) return;

  var trailCanvas = document.createElement('canvas');
  trailCanvas.className = 'cursor-trail';
  trailCanvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(trailCanvas);

  var glowCanvas = document.createElement('canvas');
  var glowCtx = glowCanvas.getContext('2d');
  var ctx = trailCanvas.getContext('2d');

  var lightEl = document.createElement('div');
  lightEl.className = 'cursor-light';
  lightEl.setAttribute('aria-hidden', 'true');
  document.body.appendChild(lightEl);

  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var W = 0;
  var H = 0;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    trailCanvas.width = Math.round(W * dpr);
    trailCanvas.height = Math.round(H * dpr);
    glowCanvas.width = Math.round(W * dpr);
    glowCanvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    glowCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  var target = { x: W * 0.5, y: H * 0.5 };
  var mid = { x: target.x, y: target.y };
  var pos = { x: target.x, y: target.y };
  var visible = false;
  var hot = 0;
  var hotGoal = 0;
  var points = [];
  var MAX_AGE_MS = 620;
  var BUCKETS = 28;

  function chaikin(pts, passes) {
    var cur = pts;
    for (var p = 0; p < passes; p++) {
      if (cur.length < 3) break;
      var next = [cur[0]];
      for (var i = 0; i < cur.length - 1; i++) {
        var a = cur[i];
        var b = cur[i + 1];
        next.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25, t: a.t * 0.75 + b.t * 0.25 });
        next.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75, t: a.t * 0.25 + b.t * 0.75 });
      }
      next.push(cur[cur.length - 1]);
      cur = next;
    }
    return cur;
  }

  window.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') return;
    target.x = e.clientX;
    target.y = e.clientY;
    if (!visible) {
      mid.x = target.x;
      mid.y = target.y;
      pos.x = target.x;
      pos.y = target.y;
      visible = true;
    }
    var overInteractive = e.target && e.target.closest && e.target.closest('input, select, textarea, .studio-stage, .aod-phone-sim, #heroLiveStage canvas');
    if (overInteractive) {
      lightEl.style.opacity = '0';
      visible = false;
      hotGoal = 0;
      return;
    }
    var hit = e.target && e.target.closest && e.target.closest('.orb-node, a, button, [data-tilt], .app-card');
    hotGoal = hit ? 1 : 0;
    lightEl.classList.toggle('hot', Boolean(hit));
  }, { passive: true });

  document.addEventListener('mouseleave', function () {
    visible = false;
    hotGoal = 0;
    lightEl.style.opacity = '0';
  });

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;

    // 2-stage spring smoothing matching reference (rate 22 then 14)
    var k1 = 1 - Math.exp(-22 * dt);
    var k2 = 1 - Math.exp(-14 * dt);
    mid.x += (target.x - mid.x) * k1;
    mid.y += (target.y - mid.y) * k1;
    pos.x += (mid.x - pos.x) * k2;
    pos.y += (mid.y - pos.y) * k2;

    hot += (hotGoal - hot) * (1 - Math.exp(-12 * dt));
    var scale = 1 + hot * 0.35;

    if (visible) {
      lightEl.style.opacity = '1';
      lightEl.style.transform = 'translate3d(' + pos.x.toFixed(1) + 'px,' + pos.y.toFixed(1) + 'px,0) scale(' + scale.toFixed(3) + ')';

      var lastPt = points[points.length - 1];
      if (!lastPt || Math.hypot(pos.x - lastPt.x, pos.y - lastPt.y) >= 3) {
        points.push({ x: pos.x, y: pos.y, t: now });
      }
    }

    // Prune aged points
    while (points.length && now - points[0].t > MAX_AGE_MS) {
      points.shift();
    }

    ctx.clearRect(0, 0, W, H);
    glowCtx.clearRect(0, 0, W, H);

    if (points.length >= 2) {
      var smooth = chaikin(points, 2);
      var isLight = document.documentElement.getAttribute('data-theme') === 'light';
      var mul = 1 + hot * 0.4;

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalCompositeOperation = 'lighten';
      glowCtx.lineCap = 'round';
      glowCtx.lineJoin = 'round';

      for (var i = 0; i < smooth.length - 1; i++) {
        var a = smooth[i];
        var b = smooth[i + 1];
        var age = (now - (a.t + b.t) * 0.5) / MAX_AGE_MS;
        var o = Math.max(0, Math.min(1, 1 - age));
        if (o <= 0.01) continue;
        var alpha = Math.pow(o, 1.45);
        var taper = (0.25 + 0.85 * o) * mul;
        var headRatio = i / Math.max(1, smooth.length - 1);
        var rgb = headRatio > 0.55
          ? (isLight ? '0, 155, 190' : '0, 245, 212')
          : (isLight ? '215, 28, 130' : '255, 60, 172');

        glowCtx.strokeStyle = 'rgba(' + rgb + ',' + (alpha * 0.42).toFixed(3) + ')';
        glowCtx.lineWidth = 8 * taper;
        glowCtx.beginPath();
        glowCtx.moveTo(a.x, a.y);
        glowCtx.lineTo(b.x, b.y);
        glowCtx.stroke();

        ctx.strokeStyle = 'rgba(' + rgb + ',' + (alpha * 0.85).toFixed(3) + ')';
        ctx.lineWidth = 2.0 * taper;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.save();
      ctx.filter = 'blur(7px)';
      ctx.drawImage(glowCanvas, 0, 0, W, H);
      ctx.restore();
    }

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
