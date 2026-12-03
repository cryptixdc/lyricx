/* LYRICX 3D Canvas Engine — interactive perspective torus + floating lyric particles driven by pointer and scroll */
(function () {
  'use strict';
  var canvas = document.getElementById('scene3d');
  if (!canvas) return;
  var ctx = canvas.getContext('2d');
  if (!ctx) return;

  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var width = 0;
  var height = 0;
  var dpr = 1;

  var mouseX = 0;
  var mouseY = 0;
  var targetMouseX = 0;
  var targetMouseY = 0;
  var scrollProgress = 0;

  // Build 3D torus knot / harmonic ring vertices + ambient depth particles.
  var ringPoints = [];
  var RING_COUNT = 160;
  for (var i = 0; i < RING_COUNT; i++) {
    var u = (i / RING_COUNT) * Math.PI * 2;
    var p = 2;
    var q = 3;
    var r = 1.65 + 0.52 * Math.cos(q * u);
    ringPoints.push({
      x: r * Math.cos(p * u),
      y: r * Math.sin(p * u),
      z: 0.68 * Math.sin(q * u),
      phase: u
    });
  }

  var stars = [];
  var STAR_COUNT = 95;
  for (var s = 0; s < STAR_COUNT; s++) {
    stars.push({
      x: (Math.random() - 0.5) * 6.5,
      y: (Math.random() - 0.5) * 5.2,
      z: Math.random() * 5.0 - 2.5,
      size: 1.0 + Math.random() * 2.2,
      hue: s % 3 === 0 ? 'cyan' : s % 3 === 1 ? 'purple' : 'pink'
    });
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function project(x, y, z, rx, ry, rz, camDist) {
    // Rotate around Y
    var cy = Math.cos(ry), sy = Math.sin(ry);
    var x1 = x * cy - z * sy;
    var z1 = x * sy + z * cy;
    // Rotate around X
    var cx = Math.cos(rx), sx = Math.sin(rx);
    var y2 = y * cx - z1 * sx;
    var z2 = y * sx + z1 * cx;
    // Rotate around Z
    var cz = Math.cos(rz), sz = Math.sin(rz);
    var x3 = x1 * cz - y2 * sz;
    var y3 = x1 * sz + y2 * cz;

    var denom = Math.max(0.6, camDist - z2);
    var fov = Math.min(width, height) * 0.62;
    return {
      x: width * 0.5 + (x3 * fov) / denom,
      y: height * 0.48 + (y3 * fov) / denom,
      scale: fov / denom,
      depth: z2
    };
  }

  function palette() {
    var light = document.documentElement.getAttribute('data-theme') === 'light';
    return light
      ? {
          purple: 'rgba(109, 40, 217, ',
          cyan: 'rgba(8, 145, 178, ',
          pink: 'rgba(219, 39, 119, ',
          ribbonAlpha: 0.22
        }
      : {
          purple: 'rgba(167, 139, 250, ',
          cyan: 'rgba(34, 211, 238, ',
          pink: 'rgba(244, 114, 182, ',
          ribbonAlpha: 0.34
        };
  }

  function drawFrame(nowMs) {
    var t = nowMs * 0.00055;
    mouseX += (targetMouseX - mouseX) * 0.06;
    mouseY += (targetMouseY - mouseY) * 0.06;

    var maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    scrollProgress = Math.min(1, Math.max(0, window.scrollY / maxScroll));

    ctx.clearRect(0, 0, width, height);
    var colors = palette();

    var rx = 0.45 + mouseY * 0.38 + scrollProgress * 1.35;
    var ry = t * 0.7 + mouseX * 0.55 + scrollProgress * 1.8;
    var rz = t * 0.22;
    var camDist = 4.9 - scrollProgress * 0.7;

    // 1. Ambient 3D stars / notes
    for (var i = 0; i < stars.length; i++) {
      var st = stars[i];
      var zDrift = ((st.z + t * 0.45 + scrollProgress * 2.2) % 5.0) - 2.5;
      var p = project(st.x, st.y, zDrift, mouseY * 0.2, mouseX * 0.2, 0, 5.2);
      var alpha = Math.max(0.08, Math.min(0.68, (p.depth + 2.5) / 5.0));
      var prefix = st.hue === 'cyan' ? colors.cyan : st.hue === 'pink' ? colors.pink : colors.purple;
      ctx.fillStyle = prefix + alpha.toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.8, st.size * (p.scale / 220)), 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. 3D Kinetic Torus Knot Ribbon (subtle geometric centerpiece behind content)
    var projected = [];
    for (var k = 0; k < ringPoints.length; k++) {
      var pt = ringPoints[k];
      var wave = 1 + 0.07 * Math.sin(pt.phase * 4 + t * 3.0);
      projected.push(project(pt.x * wave, pt.y * wave, pt.z * wave, rx, ry, rz, camDist));
    }

    ctx.lineWidth = 1.4;
    for (var j = 0; j < projected.length; j++) {
      var a = projected[j];
      var b = projected[(j + 1) % projected.length];
      var segAlpha = Math.max(0.05, Math.min(colors.ribbonAlpha, (a.depth + 2.2) * 0.09));
      ctx.strokeStyle = (j % 2 === 0 ? colors.purple : colors.cyan) + segAlpha.toFixed(2) + ')';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      if (j % 4 === 0) {
        ctx.fillStyle = colors.cyan + Math.min(0.55, segAlpha * 1.6).toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc(a.x, a.y, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (!reduced) {
      window.requestAnimationFrame(drawFrame);
    }
  }

  window.addEventListener('pointermove', function (e) {
    targetMouseX = (e.clientX / Math.max(1, width) - 0.5) * 2;
    targetMouseY = (e.clientY / Math.max(1, height) - 0.5) * 2;
  }, { passive: true });

  window.addEventListener('resize', resize, { passive: true });
  resize();
  window.requestAnimationFrame(drawFrame);
})();
