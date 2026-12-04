/* LYRICX Spatial 3D Wireframe Architecture, Drag-Orbit Camera & Projected Track Orbs */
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

  // Camera spherical coordinates + smooth damping
  var cam = { theta: 0.55, phi: 0.58, dist: 860 };
  var goal = { theta: 0.55, phi: 0.58, dist: 860 };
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
      goal.phi = Math.max(0.24, Math.min(1.18, goal.phi + dy * 0.004));
    }, { passive: true });
    window.addEventListener('pointerup', function () {
      dragging = false;
      canvas.classList.remove('grabbing');
    });
  }

  // Scroll-reactive depth glide
  window.addEventListener('scroll', function () {
    var ratio = Math.min(1, (window.scrollY || 0) / Math.max(1, window.innerHeight * 1.4));
    goal.dist = 860 - ratio * 230;
  }, { passive: true });

  // Build Architectural Wireframe Pavilion Geometry (edges: [x1,y1,z1, x2,y2,z2, alpha])
  var edges = [];
  function addEdge(x1, y1, z1, x2, y2, z2, weight) {
    edges.push([x1, y1, z1, x2, y2, z2, weight || 1]);
  }
  function addRect(cx, cz, y, w, d, weight) {
    var hw = w / 2;
    var hd = d / 2;
    addEdge(cx - hw, y, cz - hd, cx + hw, y, cz - hd, weight);
    addEdge(cx + hw, y, cz - hd, cx + hw, y, cz + hd, weight);
    addEdge(cx + hw, y, cz + hd, cx - hw, y, cz + hd, weight);
    addEdge(cx - hw, y, cz + hd, cx - hw, y, cz - hd, weight);
  }
  function addBox(cx, yBottom, cz, w, h, d, weight) {
    var hw = w / 2;
    var hd = d / 2;
    var yTop = yBottom + h;
    addRect(cx, cz, yBottom, w, d, weight);
    addRect(cx, cz, yTop, w, d, weight);
    addEdge(cx - hw, yBottom, cz - hd, cx - hw, yTop, cz - hd, weight);
    addEdge(cx + hw, yBottom, cz - hd, cx + hw, yTop, cz - hd, weight);
    addEdge(cx + hw, yBottom, cz + hd, cx + hw, yTop, cz + hd, weight);
    addEdge(cx - hw, yBottom, cz + hd, cx - hw, yTop, cz + hd, weight);
  }

  // Terrain topographic grid
  for (var g = -440; g <= 440; g += 88) {
    addEdge(g, 0, -440, g, 0, 440, 0.22);
    addEdge(-440, 0, g, 440, 0, g, 0.22);
  }
  // Stepped Pavilion Base & Main Hall
  addBox(0, 0, 0, 320, 14, 210, 0.55);
  addBox(-30, 14, -10, 220, 74, 140, 0.95);
  addBox(95, 14, 30, 96, 52, 86, 0.85);
  // Facade truss columns & cross-bracing (mirrors wireframe colonnade in reference)
  for (var cx = -130; cx <= 70; cx += 40) {
    addEdge(cx, 14, 60, cx, 88, 60, 0.72);
    addEdge(cx, 14, -80, cx, 88, -80, 0.55);
    if (cx < 70) {
      addEdge(cx, 14, 60, cx + 40, 52, 60, 0.42);
      addEdge(cx + 40, 14, 60, cx, 52, 60, 0.42);
    }
  }
  // Acoustic canopy frames & vinyl-spire antenna
  addBox(-30, 88, -10, 244, 10, 162, 0.95);
  addEdge(0, 98, 0, 0, 175, 0, 0.9);
  // Concentric orbital rings on floor & halo
  function addCircle(r, y, segs, weight) {
    for (var i = 0; i < segs; i++) {
      var a1 = (i / segs) * Math.PI * 2;
      var a2 = ((i + 1) / segs) * Math.PI * 2;
      addEdge(Math.cos(a1) * r, y, Math.sin(a1) * r, Math.cos(a2) * r, y, Math.sin(a2) * r, weight);
    }
  }
  addCircle(240, 1, 48, 0.38);
  addCircle(360, 1, 60, 0.28);
  addCircle(490, 1, 64, 0.2);
  addCircle(82, 134, 32, 0.65);

  // Floating atmospheric dust particles
  var motes = [];
  for (var m = 0; m < 64; m++) {
    var ang = Math.random() * Math.PI * 2;
    var rad = 110 + Math.random() * 440;
    motes.push({
      x: Math.cos(ang) * rad,
      y: 12 + Math.random() * 190,
      z: Math.sin(ang) * rad,
      phase: Math.random() * Math.PI * 2,
      size: 1 + Math.random() * 1.8
    });
  }

  // Project 3D world point to 2D viewport
  function project(wx, wy, wz) {
    var cosT = Math.cos(cam.theta);
    var sinT = Math.sin(cam.theta);
    var cosP = Math.cos(cam.phi);
    var sinP = Math.sin(cam.phi);

    // Rotate Y (theta)
    var rx = wx * cosT - wz * sinT;
    var rz = wx * sinT + wz * cosT;
    // Rotate X (phi) around target height y=44
    var cy = wy - 44;
    var ry = cy * cosP - rz * sinP;
    var depth = cy * sinP + rz * cosP + cam.dist;

    if (depth < 80) return null;
    var fov = Math.min(W, H) * 0.96;
    var scale = fov / depth;
    // Offset stage gently to the right when left place-card is visible on desktop desktop home
    var centerX = (hasStage && W > 980) ? W * 0.58 : W * 0.5;
    var centerY = H * 0.54;
    return {
      x: centerX + rx * scale,
      y: centerY - ry * scale,
      scale: scale,
      depth: depth
    };
  }

  // Track orbs API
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
      var radius = idx % 2 === 0 ? 275 : 355;
      var height = 42 + ((idx * 37) % 90);
      trackAnchors.push({
        x: Math.cos(angle) * radius,
        y: height,
        z: Math.sin(angle) * radius,
        angle: angle
      });

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'orb-node';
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
      goal.theta += dt * (hasStage ? 0.055 : 0.04);
    }

    var ease = 1 - Math.exp(-5.5 * dt);
    cam.theta += (goal.theta - cam.theta) * ease;
    cam.phi += (goal.phi - cam.phi) * ease;
    cam.dist += (goal.dist - cam.dist) * ease;

    ctx.clearRect(0, 0, W, H);
    var isLight = document.documentElement.getAttribute('data-theme') === 'light';

    // Subtle radial ambient atmospheric wash behind wireframe monument
    var originP = project(0, 30, 0);
    if (originP) {
      var bgGrad = ctx.createRadialGradient(originP.x, originP.y, 12, originP.x, originP.y, Math.max(W, H) * 0.56);
      bgGrad.addColorStop(0, isLight ? 'rgba(164, 108, 32, 0.14)' : 'rgba(255, 217, 163, 0.12)');
      bgGrad.addColorStop(0.45, isLight ? 'rgba(164, 108, 32, 0.04)' : 'rgba(18, 22, 34, 0.25)');
      bgGrad.addColorStop(1, 'rgba(5, 6, 8, 0)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);
    }

    // Draw 3D Architectural Wireframe Edges
    ctx.lineCap = 'round';
    var lineRGB = isLight ? '28, 24, 20' : '255, 238, 214';
    for (var i = 0; i < edges.length; i++) {
      var e = edges[i];
      var p1 = project(e[0], e[1], e[2]);
      var p2 = project(e[3], e[4], e[5]);
      if (!p1 || !p2) continue;
      var depthFade = Math.max(0.18, Math.min(1, 950 / ((p1.depth + p2.depth) * 0.5)));
      var alpha = e[6] * depthFade * (isLight ? 0.48 : 0.72);
      ctx.strokeStyle = 'rgba(' + lineRGB + ',' + alpha.toFixed(3) + ')';
      ctx.lineWidth = e[6] > 0.75 ? 1.25 : 0.75;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }

    // Draw drifting light motes
    var moteRGB = isLight ? '164, 108, 32' : '255, 224, 182';
    for (var k = 0; k < motes.length; k++) {
      var mt = motes[k];
      var fy = mt.y + Math.sin(now * 0.0012 + mt.phase) * 8;
      var pm = project(mt.x, fy, mt.z);
      if (!pm) continue;
      var pulse = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(now * 0.002 + mt.phase));
      ctx.fillStyle = 'rgba(' + moteRGB + ',' + (pulse * (isLight ? 0.55 : 0.75)).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(pm.x, pm.y, mt.size * pm.scale * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Project Orbital Track Nodes & draw Golden Hover Ray (mirrors reference)
    if (trackAnchors.length && orbEls.length) {
      var centerProj = project(0, 46, 0);
      for (var t = 0; t < trackAnchors.length; t++) {
        var ta = trackAnchors[t];
        var orbY = ta.y + Math.sin(now * 0.0014 + t) * 5;
        var pt = project(ta.x, orbY, ta.z);
        var base = project(ta.x, 0, ta.z);
        var el = orbEls[t];
        if (!pt) {
          el.style.display = 'none';
          continue;
        }
        el.style.display = 'flex';
        var z = Math.round(2000 - pt.depth);
        var s = Math.max(0.62, Math.min(1.3, pt.scale * 1.15));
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

        // Draw luminous golden vector ray on hover or selection
        if ((t === hoveredIdx || t === selectedIdx) && centerProj) {
          var rayGrad = ctx.createLinearGradient(centerProj.x, centerProj.y, pt.x, pt.y);
          rayGrad.addColorStop(0, 'rgba(255, 230, 0, 0.05)');
          rayGrad.addColorStop(1, 'rgba(255, 224, 182, 0.85)');
          ctx.strokeStyle = rayGrad;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(centerProj.x, centerProj.y);
          ctx.lineTo(pt.x, pt.y);
          ctx.stroke();
        }
      }
    }

    requestAnimationFrame(render);
  }
  requestAnimationFrame(render);
})();
