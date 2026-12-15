/* LyricXY v1.6.0 — Live Three.js 3D Kerala Munnar, Neelakurinji, God-Rays, Fireflies & Verci Line-Stars (#retroBg) */
import * as THREE from './vendor/three.module.min.js';

(function () {
  var canvas = document.getElementById('retroBg');
  if (!canvas) return;
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) {
    canvas.setAttribute('data-fallback2d', '1');
    return;
  }
  canvas.setAttribute('data-mode3d', '1');
  canvas.addEventListener('webglcontextlost', function (ev) {
    ev.preventDefault();
    var fb = document.createElement('canvas');
    fb.id = 'retroBg';
    fb.setAttribute('aria-hidden', 'true');
    fb.setAttribute('data-fallback2d', '1');
    if (canvas.parentNode) canvas.parentNode.replaceChild(fb, canvas);
  });

  var dpr = Math.min(window.devicePixelRatio || 1, 1.75);
  var W = window.innerWidth;
  var H = window.innerHeight;
  renderer.setPixelRatio(dpr);
  renderer.setSize(W, H, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  var scene = new THREE.Scene();
  var fog = new THREE.FogExp2(0x062017, 0.015);
  scene.fog = fog;

  var camera = new THREE.PerspectiveCamera(45, W / Math.max(1, H), 0.1, 140);
  camera.position.set(0, 2.2, 24);
  camera.lookAt(0, 0.6, -12);

  var hemi = new THREE.HemisphereLight(0xa7f3d0, 0x03110b, 1.25);
  var rim = new THREE.DirectionalLight(0xc4b5fd, 1.5);
  rim.position.set(14, 16, -24);
  scene.add(hemi, rim);

  /* 1. Sculpted 3D 5-petal Neelakurinji Bell Flower Geometry */
  function createKurinjiGeom() {
    var pos = [];
    var col = [];
    function tri(ax, ay, az, ar, ag, ab, bx, by, bz, br, bg, bb, cx, cy, cz, cr, cg, cb) {
      pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
      col.push(ar, ag, ab, br, bg, bb, cr, cg, cb);
    }
    for (var p = 0; p < 5; p++) {
      var a = (p / 5) * Math.PI * 2;
      var lx = Math.cos(a - 0.5) * 0.44, ly = Math.sin(a - 0.5) * 0.44;
      var rx = Math.cos(a + 0.5) * 0.44, ry = Math.sin(a + 0.5) * 0.44;
      var tx = Math.cos(a) * 0.88, ty = Math.sin(a) * 0.88;
      tri(0, 0, -0.26, 0.25, 0.12, 0.62, lx, ly, 0.14, 0.56, 0.4, 0.96, rx, ry, 0.14, 0.56, 0.4, 0.96);
      tri(lx, ly, 0.14, 0.6, 0.46, 0.98, tx, ty, 0.32, 0.92, 0.86, 1.0, rx, ry, 0.14, 0.6, 0.46, 0.98);
      tri(0, 0, -0.34, 0.08, 0.42, 0.26, rx * 0.46, ry * 0.46, -0.02, 0.18, 0.68, 0.4, lx * 0.46, ly * 0.46, -0.02, 0.18, 0.68, 0.4);
      var sa = a + 0.2;
      var ax = Math.cos(sa) * 0.22, ay = Math.sin(sa) * 0.22;
      tri(Math.cos(sa) * 0.04, Math.sin(sa) * 0.04, -0.04, 0.98, 0.82, 0.34, ax - Math.sin(sa) * 0.04, ay + Math.cos(sa) * 0.04, 0.28, 1.0, 0.96, 0.72, ax + Math.sin(sa) * 0.04, ay - Math.cos(sa) * 0.04, 0.28, 1.0, 0.96, 0.72);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }

  /* 2. Soft Radial Firefly / Line-Star / Light-Ray Canvas Textures */
  function makeGlowTex(inner, mid) {
    var c = document.createElement('canvas');
    c.width = 96; c.height = 96;
    var x = c.getContext('2d');
    if (!x) return new THREE.CanvasTexture(c);
    var g = x.createRadialGradient(48, 48, 0, 48, 48, 48);
    g.addColorStop(0, inner);
    g.addColorStop(0.35, mid);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 96, 96);
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  function makeStarTex() {
    var c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    var x = c.getContext('2d');
    if (!x) return new THREE.CanvasTexture(c);
    x.translate(64, 64);
    var g = x.createRadialGradient(0, 0, 0, 0, 0, 38);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.3, 'rgba(253,230,138,0.72)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(-64, -64, 128, 128);
    for (var i = 0; i < 4; i++) {
      x.save(); x.rotate(i * Math.PI * 0.5);
      var lg = x.createLinearGradient(0, 0, 62, 0);
      lg.addColorStop(0, 'rgba(255,255,255,0.95)');
      lg.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = lg;
      x.beginPath(); x.moveTo(0, -2.5); x.lineTo(62, 0); x.lineTo(0, 2.5); x.closePath(); x.fill();
      x.restore();
    }
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  /* 3. Layered 3D Munnar Tea Ridges + Contour Lines */
  var ridges = [];
  var ridgeDefs = [
    { z: -42, w: 112, baseY: -3.2, amp: 4.5, ph: 0.4, c: 0x0b3a2b },
    { z: -24, w: 86, baseY: -4.4, amp: 3.1, ph: 1.9, c: 0x07291e },
    { z: -9, w: 66, baseY: -5.5, amp: 2.0, ph: 3.1, c: 0x041811 },
  ];
  for (var r = 0; r < ridgeDefs.length; r++) {
    var rd = ridgeDefs[r];
    var pos = [], idx = [], cpts = [];
    var nx = 56, ny = 8;
    for (var iy = 0; iy <= ny; iy++) {
      var v = iy / ny;
      for (var ix = 0; ix <= nx; ix++) {
        var u = ix / nx;
        var normX = u * 2 - 1;
        var crest = rd.baseY + (Math.sin(u * Math.PI * 2.5 + rd.ph) * 0.6 + Math.cos(u * Math.PI * 4.8 - rd.ph) * 0.4) * rd.amp;
        var y = crest * (1 - v) + (-26) * v;
        pos.push(normX * rd.w * 0.5, y, v * 12);
      }
    }
    for (var iy2 = 0; iy2 < ny; iy2++) {
      for (var ix2 = 0; ix2 < nx; ix2++) {
        var a = iy2 * (nx + 1) + ix2, b = a + 1, c = a + nx + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    for (var row = 1; row <= 3; row++) {
      var rv = row * 0.18;
      for (var cx = 0; cx < nx; cx++) {
        var u0 = cx / nx, u1 = (cx + 1) / nx;
        var y0 = (rd.baseY + (Math.sin(u0 * Math.PI * 2.5 + rd.ph) * 0.6 + Math.cos(u0 * Math.PI * 4.8 - rd.ph) * 0.4) * rd.amp) * (1 - rv) + (-26) * rv + 0.08;
        var y1 = (rd.baseY + (Math.sin(u1 * Math.PI * 2.5 + rd.ph) * 0.6 + Math.cos(u1 * Math.PI * 4.8 - rd.ph) * 0.4) * rd.amp) * (1 - rv) + (-26) * rv + 0.08;
        cpts.push((u0 * 2 - 1) * rd.w * 0.5, y0, rv * 12 + 0.1, (u1 * 2 - 1) * rd.w * 0.5, y1, rv * 12 + 0.1);
      }
    }
    var rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    rg.setIndex(idx);
    rg.computeVertexNormals();
    var rm = new THREE.MeshStandardMaterial({ color: rd.c, roughness: 0.88 });
    var rmesh = new THREE.Mesh(rg, rm);
    rmesh.position.z = rd.z;

    var cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(cpts, 3));
    var cm = new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.25 });
    var cline = new THREE.LineSegments(cg, cm);
    cline.position.z = rd.z;

    scene.add(rmesh, cline);
    ridges.push({ meshMat: rm, lineMat: cm });
  }

  /* 4. 84 Swirling 3D Neelakurinji Blossoms */
  var KCOUNT = 84;
  var kGeom = createKurinjiGeom();
  var kMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.3, emissive: 0x7c3aed, emissiveIntensity: 0.42, side: THREE.DoubleSide
  });
  var kInst = new THREE.InstancedMesh(kGeom, kMat, KCOUNT);
  kInst.frustumCulled = false;
  scene.add(kInst);
  var kurinjis = [];
  for (var ki = 0; ki < KCOUNT; ki++) {
    kurinjis.push({
      x: ((ki * 0.618) % 1 - 0.5) * 38,
      y: -5 + ((ki * 0.382) % 1) * 16,
      z: -22 + ((ki * 0.754) % 1) * 32,
      s: 0.32 + (ki % 5) * 0.1,
      ph: ki * 0.9,
      sp: 0.35 + (ki % 4) * 0.15
    });
  }

  /* 5. Volumetric Diagonal God-Rays + Drifting Light Fog Billows */
  var rayTex = makeGlowTex('rgba(253,230,138,0.34)', 'rgba(110,231,183,0.14)');
  var rayGeom = new THREE.PlaneGeometry(14, 46);
  for (var bi = 0; bi < 4; bi++) {
    var bMat = new THREE.MeshBasicMaterial({ map: rayTex, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    var bMesh = new THREE.Mesh(rayGeom, bMat);
    bMesh.position.set(-18 + bi * 12, 8, -28 + (bi % 2) * 8);
    bMesh.rotation.z = -0.32;
    bMesh.scale.set(0.65, 1.4, 1);
    scene.add(bMesh);
  }
  var fogTex = makeGlowTex('rgba(209,250,229,0.28)', 'rgba(196,181,253,0.08)');
  var fogGeom = new THREE.PlaneGeometry(46, 13);
  var fogSheets = [];
  for (var fg = 0; fg < 6; fg++) {
    var fgMat = new THREE.MeshBasicMaterial({ map: fogTex, transparent: true, opacity: fg > 3 ? 0.14 : 0.24, depthWrite: false, fog: false });
    var fgMesh = new THREE.Mesh(fogGeom, fgMat);
    var fgx = -20 + fg * 8.5, fgy = -3.8 + (fg % 3) * 2.1, fgz = -28 + fg * 6.2;
    fgMesh.position.set(fgx, fgy, fgz);
    scene.add(fgMesh);
    fogSheets.push({ mesh: fgMesh, bx: fgx, by: fgy, sp: (fg % 2 === 0 ? 1 : -1) * (0.28 + (fg % 3) * 0.12), ph: fg * 1.1 });
  }

  /* 6. 210 Physics Fireflies & Sky Shooting Line-Stars + Verci Constellation */
  var FCOUNT = 210;
  var fPos = new Float32Array(FCOUNT * 3);
  var fCol = new Float32Array(FCOUNT * 3);
  var fData = [];
  for (var fi = 0; fi < FCOUNT; fi++) {
    fData.push({ x: ((fi * 0.371) % 1 - 0.5) * 44, y: -4 + ((fi * 0.713) % 1) * 14, z: -26 + (fi % 14) * 2.5, ph: fi * 1.1 });
  }
  var fGeom = new THREE.BufferGeometry();
  fGeom.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
  fGeom.setAttribute('color', new THREE.BufferAttribute(fCol, 3));
  var fMat = new THREE.PointsMaterial({ size: 0.95, map: makeGlowTex('#ffffff', 'rgba(253,230,138,0.5)'), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  var fPts = new THREE.Points(fGeom, fMat);
  fPts.frustumCulled = false;
  scene.add(fPts);

  var SCOUNT = 8;
  var shootPos = new Float32Array(SCOUNT * 6);
  var shootData = [];
  for (var sj = 0; sj < SCOUNT; sj++) {
    shootData.push({ x: -24 + sj * 7, y: 6 + (sj % 3) * 3, z: -32 + (sj % 4) * 5, vx: 11 + sj * 1.3, vy: -3.2 - (sj % 3) * 0.7, ph: sj * 0.7 });
  }
  var shootGeom = new THREE.BufferGeometry();
  shootGeom.setAttribute('position', new THREE.BufferAttribute(shootPos, 3));
  var shootMat = new THREE.LineBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  var shootLines = new THREE.LineSegments(shootGeom, shootMat);
  shootLines.frustumCulled = false;
  scene.add(shootLines);

  /* Verci Star Nodes + Connecting Sky Constellation Filament + Shooting Streaks */
  var STAR_NODES = 12;
  var starAnchorPts = [];
  var wireStarMat = new THREE.LineBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.52 });
  var starSpriteMat = new THREE.SpriteMaterial({ map: makeStarTex(), color: 0xc4b5fd, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
  var starNodes = [];
  var wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.Float32BufferAttribute([-1,0,0, 1,0,0, 0,-1,0, 0,1,0, -0.45,-0.45,0, 0.45,0.45,0, -0.45,0.45,0, 0.45,-0.45,0], 3));

  for (var si = 0; si < STAR_NODES; si++) {
    var sx = -24 + (si / (STAR_NODES - 1)) * 48;
    var sy = 4.5 + Math.sin(si * 1.1) * 3.8 + (si % 2) * 1.4;
    var sz = -18 + Math.cos(si * 1.4) * 7;
    starAnchorPts.push(new THREE.Vector3(sx, sy, sz));
    var wStar = new THREE.LineSegments(wg, wireStarMat);
    wStar.position.set(sx, sy, sz);
    wStar.scale.setScalar(0.32);
    var spStar = new THREE.Sprite(starSpriteMat);
    spStar.position.set(sx, sy, sz);
    spStar.scale.setScalar(1.25);
    scene.add(wStar, spStar);
    starNodes.push({ wire: wStar, sprite: spStar, bx: sx, by: sy, bz: sz, ph: si * 0.8 });
  }
  var constCurve = new THREE.CatmullRomCurve3(starAnchorPts);
  var constPts = constCurve.getPoints(120);
  var constGeom = new THREE.BufferGeometry().setFromPoints(constPts);
  var constLitGeom = new THREE.BufferGeometry().setFromPoints(constPts);
  var constBaseMat = new THREE.LineBasicMaterial({ color: 0x6ee7b7, transparent: true, opacity: 0.22 });
  var constLitMat = new THREE.LineBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending });
  var constBase = new THREE.Line(constGeom, constBaseMat);
  var constLit = new THREE.Line(constLitGeom, constLitMat);
  scene.add(constBase, constLit);

  var ptrX = 0, ptrY = 0;
  window.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'touch' && W > 0 && H > 0) {
      ptrX = (e.clientX / W - 0.5) * 2;
      ptrY = (e.clientY / H - 0.5) * 2;
    }
  }, { passive: true });

  var lastTheme = null;
  function applyThemeColors() {
    var curTheme = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    if (curTheme === lastTheme) return;
    lastTheme = curTheme;
    var isLight = curTheme === 'light';
    fog.color.setHex(isLight ? 0xdff2e7 : 0x04150e);
    renderer.setClearColor(isLight ? 0xeef7f1 : 0x04110c, 1);
    var ridgeColors = isLight ? [0x86efac, 0x6ee7b7, 0x34d399] : [0x0b3a2b, 0x07291e, 0x041811];
    for (var rIdx = 0; rIdx < ridges.length; rIdx++) {
      ridges[rIdx].meshMat.color.setHex(ridgeColors[rIdx]);
      ridges[rIdx].lineMat.color.setHex(isLight ? 0x047857 : 0x6ee7b7);
    }
  }

  window.addEventListener('resize', function () {
    W = window.innerWidth; H = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    camera.aspect = W / Math.max(1, H);
    camera.updateProjectionMatrix();
    if (reduced) requestAnimationFrame(render);
  });

  if (typeof MutationObserver !== 'undefined') {
    new MutationObserver(function () {
      applyThemeColors();
      if (reduced) requestAnimationFrame(render);
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }

  var dummy = new THREE.Object3D();
  var tmpC = new THREE.Color();

  function render(now) {
    if (!document.hidden && canvas.isConnected) {
      var t = now * 0.001;
      applyThemeColors();

      var scrollFrac = Math.min(1, (window.scrollY || 0) / 1400);
      camera.position.x += (ptrX * 2.4 + Math.sin(t * 0.25) * 1.4 - camera.position.x) * 0.04;
      camera.position.y += (-ptrY * 1.2 + 2.2 - scrollFrac * 1.6 - camera.position.y) * 0.04;
      camera.lookAt(camera.position.x * 0.25, 0.5 - scrollFrac * 0.8, -12);

      for (var fgIdx = 0; fgIdx < fogSheets.length; fgIdx++) {
        var fgs = fogSheets[fgIdx];
        var fSpan = 54;
        fgs.mesh.position.x = ((((fgs.bx + t * fgs.sp) % fSpan) + fSpan) % fSpan) - fSpan * 0.5;
        fgs.mesh.position.y = fgs.by + Math.sin(t * 0.38 + fgs.ph) * 0.65;
      }

      // Update swirling 3D Neelakurinji flowers
      for (var i = 0; i < KCOUNT; i++) {
        var k = kurinjis[i];
        var x = k.x + Math.sin(t * k.sp + k.ph) * 2.8;
        var y = k.y + Math.cos(t * 0.55 + k.ph) * 1.4;
        var z = ((((k.z + t * 1.1 + 22) % 32) + 32) % 32) - 22;
        dummy.position.set(x, y, z);
        dummy.rotation.set(t * 0.6 + k.ph, t * 0.8 + k.ph, t * 0.4);
        dummy.scale.setScalar(k.s);
        dummy.updateMatrix();
        kInst.setMatrixAt(i, dummy.matrix);
      }
      kInst.instanceMatrix.needsUpdate = true;

      // Update physics fireflies crossing light rays
      for (var j = 0; j < FCOUNT; j++) {
        var f = fData[j];
        var rawFx = f.x + Math.sin(t * 0.7 + f.ph) * 3.5 + 22;
        var fx = (((rawFx % 44) + 44) % 44) - 22;
        var fy = f.y + Math.cos(t * 0.85 + f.ph) * 2.2;
        fPos[j * 3] = fx;
        fPos[j * 3 + 1] = fy;
        fPos[j * 3 + 2] = f.z;
        var pulse = 0.45 + 0.55 * Math.sin(t * 2.8 + f.ph);
        tmpC.setHex(j % 3 === 0 ? 0xa78bfa : (j % 3 === 1 ? 0xfde68a : 0x6ee7b7)).multiplyScalar(pulse);
        fCol[j * 3] = tmpC.r; fCol[j * 3 + 1] = tmpC.g; fCol[j * 3 + 2] = tmpC.b;
      }
      fGeom.attributes.position.needsUpdate = true;
      fGeom.attributes.color.needsUpdate = true;

      // Animate shooting Line-Stars across sky
      for (var sj2 = 0; sj2 < SCOUNT; sj2++) {
        var st = shootData[sj2];
        var cyc = ((t * 0.38 + st.ph) % 1);
        var sxNow = st.x + cyc * st.vx * 2.6;
        var syNow = st.y + cyc * st.vy * 2.6;
        shootPos[sj2 * 6] = sxNow;
        shootPos[sj2 * 6 + 1] = syNow;
        shootPos[sj2 * 6 + 2] = st.z;
        shootPos[sj2 * 6 + 3] = sxNow - st.vx * 0.36;
        shootPos[sj2 * 6 + 4] = syNow - st.vy * 0.36;
        shootPos[sj2 * 6 + 5] = st.z;
      }
      shootGeom.attributes.position.needsUpdate = true;

      // Animate glowing Verci Line-Star Constellation in sky
      var wave = (Math.sin(t * 0.45) * 0.5 + 0.5);
      constLitGeom.setDrawRange(0, Math.round(12 + wave * 108));
      for (var si2 = 0; si2 < STAR_NODES; si2++) {
        var sn = starNodes[si2];
        var frac = si2 / (STAR_NODES - 1);
        var activeStar = Math.max(0.35, 1.3 - Math.abs(frac - wave) * 4.5);
        sn.wire.rotation.set(t * 0.4, t * 0.8 + sn.ph, 0);
        sn.wire.scale.setScalar(0.28 * activeStar);
        sn.sprite.scale.setScalar(0.95 * activeStar);
      }

      renderer.render(scene, camera);
    }
    if (!reduced && canvas.isConnected) requestAnimationFrame(render);
  }
  requestAnimationFrame(render);
})();
