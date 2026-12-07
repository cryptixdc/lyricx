/* LYRICX Retro Neon 3D Engine — Synthwave Horizon Grid, Rotating 3D Crystals, CRT Wireframes & Track Orbs */
(function () {
  var canvas = document.getElementById('scene');
  if (!canvas) return;
  var ctx = canvas.getContext('2d');
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var W = 0;
  var H = 0;
  var dpr = Math.min(window.devicePixelRatio || 1, 2);

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  var cam = { theta: 0.48, phi: 0.44, dist: 840 };
  var goal = { theta: 0.48, phi: 0.44, dist: 840 };
  var dragging = false;
  var dragStart = { x: 0, y: 0 };
  var hasStage = document.body.classList.contains('has-stage');

  if (hasStage && !reduced) {
    canvas.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      dragging = true;
      dragStart.x = e.clientX;
      dragStart.y = e.clientY;
      canvas.classList.add('grabbing');
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    });
    window.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var dx = e.clientX - dragStart.x;
      var dy = e.clientY - dragStart.y;
      dragStart.x = e.clientX;
      dragStart.y = e.clientY;
      goal.theta -= dx * 0.0055;
      goal.phi = Math.max(0.2, Math.min(1.12, goal.phi + dy * 0.004));
    }, { passive: true });
    window.addEventListener('pointerup', function () {
      dragging = false;
      canvas.classList.remove('grabbing');
    });
  }

  window.addEventListener('scroll', function () {
    var ratio = Math.min(1, (window.scrollY || 0) / Math.max(1, window.innerHeight * 1.4));
    goal.dist = 840 - ratio * 220;
  }, { passive: true });

  // Neon palettes: 'cyan', 'magenta', 'yellow', 'violet'
  var edges = [];
  function addEdge(x1, y1, z1, x2, y2, z2, weight, palette) {
    edges.push([x1, y1, z1, x2, y2, z2, weight || 1, palette || 'cyan']);
  }
  function addRect(cx, cz, y, w, d, weight, palette) {
    var hw = w / 2;
    var hd = d / 2;
    addEdge(cx - hw, y, cz - hd, cx + hw, y, cz - hd, weight, palette);
    addEdge(cx + hw, y, cz - hd, cx + hw, y, cz + hd, weight, palette);
    addEdge(cx + hw, y, cz + hd, cx - hw, y, cz + hd, weight, palette);
    addEdge(cx - hw, y, cz + hd, cx - hw, y, cz - hd, weight, palette);
  }
  function addBox(cx, yBottom, cz, w, h, d, weight, palette) {
    var hw = w / 2;
    var hd = d / 2;
    var yTop = yBottom + h;
    addRect(cx, cz, yBottom, w, d, weight, palette);
    addRect(cx, cz, yTop, w, d, weight, palette);
    addEdge(cx - hw, yBottom, cz - hd, cx - hw, yTop, cz - hd, weight, palette);
    addEdge(cx + hw, yBottom, cz - hd, cx + hw, yTop, cz - hd, weight, palette);
    addEdge(cx + hw, yBottom, cz + hd, cx + hw, yTop, cz + hd, weight, palette);
    addEdge(cx - hw, yBottom, cz + hd, cx - hw, yTop, cz + hd, weight, palette);
  }
  function addCircle(r, y, segs, weight, palette) {
    for (var i = 0; i < segs; i++) {
      var a1 = (i / segs) * Math.PI * 2;
      var a2 = ((i + 1) / segs) * Math.PI * 2;
      addEdge(Math.cos(a1) * r, y, Math.sin(a1) * r, Math.cos(a2) * r, y, Math.sin(a2) * r, weight, palette);
    }
  }
  function addOctahedron(cx, cy, cz, r, weight, palette) {
    var top = [cx, cy + r * 1.25, cz];
    var bot = [cx, cy - r * 1.25, cz];
    var pts = [
      [cx + r, cy, cz],
      [cx, cy, cz + r],
      [cx - r, cy, cz],
      [cx, cy, cz - r]
    ];
    for (var i = 0; i < 4; i++) {
      var p = pts[i];
      var q = pts[(i + 1) % 4];
      addEdge(p[0], p[1], p[2], q[0], q[1], q[2], weight, palette);
      addEdge(top[0], top[1], top[2], p[0], p[1], p[2], weight, palette);
      addEdge(bot[0], bot[1], bot[2], p[0], p[1], p[2], weight, palette);
    }
  }

  // Synthwave Perspective Horizon Floor Grid
  for (var g = -520; g <= 520; g += 65) {
    var isAxis = g === 0 || Math.abs(g) === 260;
    addEdge(g, 0, -520, g, 0, 520, isAxis ? 0.52 : 0.28, isAxis ? 'cyan' : 'violet');
    addEdge(-520, 0, g, 520, 0, g, isAxis ? 0.52 : 0.28, isAxis ? 'magenta' : 'violet');
  }

  // Central Retro CRT Arcade Broadcast Monument
  addBox(0, 0, 0, 310, 14, 210, 0.8, 'magenta');
  addBox(-14, 14, -6, 210, 86, 136, 1.0, 'cyan');
  // Recessed inner CRT glass frame on front face
  addBox(-14, 28, 60, 168, 56, 8, 0.95, 'yellow');
  // Side synthesizer speaker/EQ tower
  addBox(108, 14, 24, 72, 62, 76, 0.9, 'magenta');
  // Acoustic spire & cross-laser braces
  for (var cx = -114; cx <= 86; cx += 40) {
    addEdge(cx, 14, 62, cx, 100, 62, 0.68, 'cyan');
    if (cx < 86) {
      addEdge(cx, 14, 62, cx + 40, 58, 62, 0.42, 'magenta');
      addEdge(cx + 40, 14, 62, cx, 58, 62, 0.42, 'magenta');
    }
  }
  addBox(-14, 100, -6, 232, 10, 156, 1.0, 'cyan');
  addEdge(0, 110, 0, 0, 212, 0, 1.0, 'yellow');

  // Floating 3D neon wireframe octahedron crystals above & flanking the monument
  addOctahedron(0, 164, 0, 38, 1.0, 'cyan');
  addOctahedron(-190, 96, -120, 26, 0.85, 'magenta');
  addOctahedron(195, 108, 105, 24, 0.85, 'yellow');

  // Concentric neon orbital laser rings
  addCircle(245, 2, 56, 0.62, 'cyan');
  addCircle(365, 2, 64, 0.48, 'magenta');
  addCircle(495, 2, 72, 0.34, 'violet');
  addCircle(92, 164, 36, 0.78, 'magenta');

  // Glowing neon phosphor stars / data sparks
  var motes = [];
  var moteColors = ['0, 245, 212', '255, 60, 172', '255, 230, 0', '168, 85, 247'];
  for (var m = 0; m < 88; m++) {
    var ang = Math.random() * Math.PI * 2;
    var rad = 90 + Math.random() * 480;
    motes.push({
      x: Math.cos(ang) * rad,
      y: 10 + Math.random() * 230,
      z: Math.sin(ang) * rad,
      phase: Math.random() * Math.PI * 2,
      size: 1.1 + Math.random() * 2.1,
      rgb: moteColors[m % moteColors.length]
    });
  }

  function project(wx, wy, wz) {
    var cosT = Math.cos(cam.theta);
    var sinT = Math.sin(cam.theta);
    var cosP = Math.cos(cam.phi);
    var sinP = Math.sin(cam.phi);

    var rx = wx * cosT - wz * sinT;
    var rz = wx * sinT + wz * cosT;
    var cy = wy - 48;
    var ry = cy * cosP - rz * sinP;
    var depth = cy * sinP + rz * cosP + cam.dist;

    if (depth < 80) return null;
    var fov = Math.min(W, H) * 0.96;
    var scale = fov / depth;
    var centerX = (hasStage && W > 980) ? W * 0.6 : W * 0.5;
    var centerY = H * 0.56;
    return {
      x: centerX + rx * scale,
      y: centerY - ry * scale,
      scale: scale,
      depth: depth
    };
  }

  var orbsContainer = document.getElementById('orbs');
  var trackAnchors = [];
  var orbEls = [];
  var hoveredIdx = -1;
  var selectedIdx = -1;

  function setTracks(tracks, onSelect) {
    if (!orbsContainer) return;
    orbsContainer.innerHTML = '';
    trackAnchors = [];
    orbEls = [];
    tracks.forEach(function (track, idx) {
      var angle = (idx / tracks.length) * Math.PI * 2 + 0.35;
      var radius = idx % 2 === 0 ? 275 : 360;
      var height = 46 + ((idx * 37) % 96);
      trackAnchors.push({
        x: Math.cos(angle) * radius,
        y: height,
        z: Math.sin(angle) * radius,
        angle: angle
      });

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'orb-node ' + (idx % 2 === 0 ? 'orb-cyan' : 'orb-magenta');
      btn.setAttribute('aria-label', track.t + ' by ' + track.a);
      btn.innerHTML =
        '<span class="orb-stem"></span>' +
        '<span class="orb-ring"><span class="orb-core"></span></span>' +
        '<span class="orb-tag">' + track.t + '</span>';
      btn.addEventListener('pointerenter', function () {
        hoveredIdx = idx;
        if (window.LYRICX_SOUND && window.LYRICX_SOUND.chime) window.LYRICX_SOUND.chime(idx);
      });
      btn.addEventListener('pointerleave', function () {
        if (hoveredIdx === idx) hoveredIdx = -1;
      });
      btn.addEventListener('click', function () {
        selectedIdx = idx;
        focusTrack(idx);
        if (typeof onSelect === 'function') onSelect(idx);
      });
      orbsContainer.appendChild(btn);
      orbEls.push(btn);
    });
  }

  function focusTrack(idx) {
    selectedIdx = idx;
    var a = trackAnchors[idx];
    if (a) goal.theta = -a.angle + 0.65;
    orbEls.forEach(function (el, i) { el.classList.toggle('selected', i === idx); });
  }

  function setHoveredIndex(idx) { hoveredIdx = idx; }
  function clearSelection() {
    selectedIdx = -1;
    orbEls.forEach(function (el) { el.classList.remove('selected'); });
  }

  window.LYRICX_SCENE = {
    setTracks: setTracks,
    focusTrack: focusTrack,
    setHoveredIndex: setHoveredIndex,
    clearSelection: clearSelection
  };

  var last = performance.now();
  function render(now) {
    var dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;

    if (!dragging && !reduced) {
      goal.theta += dt * (hasStage ? 0.08 : 0.05);
    }

    var ease = 1 - Math.exp(-5.5 * dt);
    cam.theta += (goal.theta - cam.theta) * ease;
    cam.phi += (goal.phi - cam.phi) * ease;
    cam.dist += (goal.dist - cam.dist) * ease;

    ctx.clearRect(0, 0, W, H);
    var isLight = document.documentElement.getAttribute('data-theme') === 'light';

    // 1. Outrun Synthwave Segmented Horizon Sun + Neon Sky Wash
    var sunX = (hasStage && W > 980) ? W * 0.62 : W * 0.5;
    var sunY = H * 0.34;
    var sunR = Math.min(W, H) * 0.21;

    var haloGrad = ctx.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, Math.max(W, H) * 0.62);
    haloGrad.addColorStop(0, isLight ? 'rgba(255, 60, 172, 0.2)' : 'rgba(255, 60, 172, 0.24)');
    haloGrad.addColorStop(0.38, isLight ? 'rgba(0, 168, 255, 0.12)' : 'rgba(139, 92, 246, 0.16)');
    haloGrad.addColorStop(0.75, 'rgba(0, 245, 212, 0.04)');
    haloGrad.addColorStop(1, 'rgba(4, 2, 14, 0)');
    ctx.fillStyle = haloGrad;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.clip();
    var sunGrad = ctx.createLinearGradient(sunX, sunY - sunR, sunX, sunY + sunR);
    sunGrad.addColorStop(0, isLight ? 'rgba(255, 200, 0, 0.45)' : 'rgba(255, 230, 0, 0.52)');
    sunGrad.addColorStop(0.45, isLight ? 'rgba(255, 60, 172, 0.38)' : 'rgba(255, 60, 172, 0.48)');
    sunGrad.addColorStop(1, isLight ? 'rgba(139, 92, 246, 0.32)' : 'rgba(139, 92, 246, 0.42)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(sunX - sunR, sunY - sunR, sunR * 2, sunR * 2);
    // Horizontal CRT raster cutout stripes across lower sun
    ctx.globalCompositeOperation = 'destination-out';
    for (var s = 0; s < 7; s++) {
      var sliceY = sunY + s * (sunR * 0.135);
      var sliceH = 2 + s * 1.45;
      ctx.fillRect(sunX - sunR, sliceY, sunR * 2, sliceH);
    }
    ctx.restore();

    // 2. Glowing Neon 3D Wireframe Geometry & Grid
    var paletteRGB = isLight
      ? { cyan: '0, 155, 190', magenta: '215, 28, 130', yellow: '195, 135, 0', violet: '115, 62, 210' }
      : { cyan: '0, 245, 212', magenta: '255, 60, 172', yellow: '255, 230, 0', violet: '148, 86, 255' };

    ctx.lineCap = 'round';
    for (var i = 0; i < edges.length; i++) {
      var e = edges[i];
      var p1 = project(e[0], e[1], e[2]);
      var p2 = project(e[3], e[4], e[5]);
      if (!p1 || !p2) continue;
      var depthFade = Math.max(0.2, Math.min(1, 960 / ((p1.depth + p2.depth) * 0.5)));
      var alpha = e[6] * depthFade * (isLight ? 0.62 : 0.85);
      var rgb = paletteRGB[e[7]] || paletteRGB.cyan;
      ctx.strokeStyle = 'rgba(' + rgb + ',' + alpha.toFixed(3) + ')';
      ctx.lineWidth = e[6] > 0.78 ? 1.55 : 0.9;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }

    // 3. Drifting Neon Phosphor Sparks
    for (var k = 0; k < motes.length; k++) {
      var mt = motes[k];
      var fy = mt.y + Math.sin(now * 0.0016 + mt.phase) * 10;
      var pm = project(mt.x, fy, mt.z);
      if (!pm) continue;
      var pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(now * 0.0026 + mt.phase));
      ctx.fillStyle = 'rgba(' + mt.rgb + ',' + (pulse * (isLight ? 0.7 : 0.88)).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(pm.x, pm.y, mt.size * pm.scale * 1.05, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Orbital Track Nodes & Neon Laser Targeting Ray
    if (trackAnchors.length && orbEls.length) {
      var centerProj = project(0, 164, 0) || project(0, 54, 0);
      for (var t = 0; t < trackAnchors.length; t++) {
        var ta = trackAnchors[t];
        var orbY = ta.y + Math.sin(now * 0.0018 + t) * 7;
        var pt = project(ta.x, orbY, ta.z);
        var base = project(ta.x, 0, ta.z);
        var el = orbEls[t];
        if (!pt) {
          el.style.display = 'none';
          continue;
        }
        el.style.display = 'flex';
        var z = Math.round(2000 - pt.depth);
        var s = Math.max(0.62, Math.min(1.32, pt.scale * 1.15));
        el.style.zIndex = String(Math.max(2, z));
        el.style.transform = 'translate3d(' + pt.x.toFixed(1) + 'px,' + pt.y.toFixed(1) + 'px,0) scale(' + s.toFixed(3) + ')';
        el.classList.toggle('behind', pt.depth > cam.dist + 130);

        if (base) {
          var stem = el.querySelector('.orb-stem');
          if (stem) {
            var dy = Math.max(12, base.y - pt.y);
            stem.style.height = (dy / s).toFixed(1) + 'px';
          }
        }

        if ((t === hoveredIdx || t === selectedIdx) && centerProj) {
          var rayGrad = ctx.createLinearGradient(centerProj.x, centerProj.y, pt.x, pt.y);
          rayGrad.addColorStop(0, 'rgba(255, 60, 172, 0.25)');
          rayGrad.addColorStop(0.55, 'rgba(0, 245, 212, 0.85)');
          rayGrad.addColorStop(1, 'rgba(255, 230, 0, 0.95)');
          ctx.strokeStyle = rayGrad;
          ctx.lineWidth = 1.9;
          ctx.beginPath();
          ctx.moveTo(centerProj.x, centerProj.y);
          ctx.lineTo(pt.x, pt.y);
          ctx.stroke();
        }
      }
    }

    if (!reduced) {
      requestAnimationFrame(render);
    }
  }
  requestAnimationFrame(render);
})();
