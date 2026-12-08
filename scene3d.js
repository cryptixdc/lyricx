/* LYRICX v1.3.0 — 3D Spherical Optic Lens & Acoustic Gyroscope Field */
(function () {
  var canvas = document.getElementById('scene');
  if (!canvas) return;
  var ctx = canvas.getContext('2d');
  if (!ctx) return;

  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var W = 0;
  var H = 0;
  var dpr = 1;
  var ptr = { x: 0, y: 0, sx: 0, sy: 0 };
  var scrollNorm = 0;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  window.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') return;
    ptr.x = (e.clientX / Math.max(1, W) - 0.5) * 2;
    ptr.y = (e.clientY / Math.max(1, H) - 0.5) * 2;
  }, { passive: true });

  window.addEventListener('scroll', function () {
    var maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    scrollNorm = window.scrollY / maxScroll;
  }, { passive: true });

  var stars = [];
  for (var s = 0; s < 58; s++) {
    stars.push({
      theta: Math.random() * Math.PI * 2,
      phi: Math.acos(2 * Math.random() - 1),
      r: 220 + Math.random() * 260,
      size: 0.9 + Math.random() * 1.4,
      phase: Math.random() * Math.PI * 2,
      hue: s % 3
    });
  }

  function proj(x, y, z, fov, cx, cy) {
    var denom = fov + z;
    if (denom <= 60) return null;
    var k = fov / denom;
    return { x: cx + x * k, y: cy + y * k, k: k, z: z };
  }

  function rot(x, y, z, rx, ry) {
    var cy = Math.cos(ry), sy = Math.sin(ry);
    var x1 = x * cy - z * sy;
    var z1 = x * sy + z * cy;
    var cx = Math.cos(rx), sx = Math.sin(rx);
    var y2 = y * cx - z1 * sx;
    var z2 = y * sx + z1 * cx;
    return [x1, y2, z2];
  }

  var ringConfigs = [
    { radius: 240, tiltX: 0.42, tiltY: 0.0, speed: 0.22, colorDark: 'rgba(56, 189, 248, 0.16)', colorLight: 'rgba(2, 132, 199, 0.12)' },
    { radius: 192, tiltX: -0.58, tiltY: 0.48, speed: -0.31, colorDark: 'rgba(255, 60, 172, 0.14)', colorLight: 'rgba(219, 39, 119, 0.11)' },
    { radius: 146, tiltX: 0.85, tiltY: -0.32, speed: 0.41, colorDark: 'rgba(77, 255, 145, 0.13)', colorLight: 'rgba(5, 150, 105, 0.11)' }
  ];

  function drawFrame(now) {
    ptr.sx += (ptr.x - ptr.sx) * 0.05;
    ptr.sy += (ptr.y - ptr.sy) * 0.05;
    ctx.clearRect(0, 0, W, H);

    var light = document.documentElement.getAttribute('data-theme') === 'light';
    var t = now * 0.001;
    var cx = W * 0.74 - ptr.sx * 24;
    var cy = H * (0.42 - scrollNorm * 0.16) - ptr.sy * 18;
    var fov = Math.max(620, Math.min(980, W * 0.85));

    // Faint spherical optic rings
    ringConfigs.forEach(function (rc) {
      var rx = rc.tiltX + ptr.sy * 0.18 + t * rc.speed * 0.4;
      var ry = rc.tiltY + ptr.sx * 0.25 + t * rc.speed + scrollNorm * 2.1;
      ctx.strokeStyle = light ? rc.colorLight : rc.colorDark;
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      var started = false;
      for (var i = 0; i <= 72; i++) {
        var a = (i / 72) * Math.PI * 2;
        var p3 = rot(Math.cos(a) * rc.radius, Math.sin(a) * rc.radius, 0, rx, ry);
        var p2 = proj(p3[0], p3[1], p3[2], fov, cx, cy);
        if (!p2) continue;
        if (!started) { ctx.moveTo(p2.x, p2.y); started = true; }
        else ctx.lineTo(p2.x, p2.y);
      }
      ctx.stroke();
    });

    // Floating chromatic dust motes on spherical orbit
    for (var s = 0; s < stars.length; s++) {
      var st = stars[s];
      var th = st.theta + t * 0.08;
      var x = st.r * Math.sin(st.phi) * Math.cos(th);
      var y = st.r * Math.cos(st.phi);
      var z = st.r * Math.sin(st.phi) * Math.sin(th);
      var r3 = rot(x, y, z, ptr.sy * 0.22 + scrollNorm * 0.9, ptr.sx * 0.28);
      var p2d = proj(r3[0], r3[1], r3[2], fov, W * 0.52, H * 0.48);
      if (!p2d) continue;
      var pulse = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.4 + st.phase));
      var rgb = st.hue === 0
        ? (light ? '2,132,199' : '56,189,248')
        : (st.hue === 1 ? (light ? '219,39,119' : '255,60,172') : (light ? '5,150,105' : '77,255,145'));
      ctx.fillStyle = 'rgba(' + rgb + ',' + (pulse * 0.55).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(p2d.x, p2d.y, st.size * p2d.k, 0, Math.PI * 2);
      ctx.fill();
    }

    if (!reduced) {
      requestAnimationFrame(drawFrame);
    }
  }
  requestAnimationFrame(drawFrame);
})();
