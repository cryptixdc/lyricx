/* LyricXY v1.6.0 — Dedicated Three.js 3D Kerala Munnar Motion-Graphics & Verci Line-Star Stage Engine */
import * as THREE from './vendor/three.module.min.js';

const clamp01 = (v) => (v <= 0 ? 0 : v >= 1 ? 1 : v);

const PALETTE_PRESETS = {
  rgb: {
    skyTop: '#03120d',
    skyMid: '#09271d',
    skyLow: '#173830',
    ridgeFar: 0x0f3b2c,
    ridgeMid: 0x09281d,
    ridgeNear: 0x041710,
    contourHex: 0x34d399,
    fogHex: 0x99f6e4,
    rayHex: 0xfef3c7,
    wfHex: 0xa7f3d0,
    kurinjiEmissive: 0x7c3aed,
    heroEmissive: 0xa78bfa,
    activeCore: '#fde68a',
    activeTip: '#ddd6fe',
    activeGlow: '#8b5cf6',
    doneInk: '#a7f3d0',
    futureInk: 'rgba(221, 214, 254, 0.48)',
    lineHex: 0xfde68a,
    fireflyHexes: [0xfde68a, 0x6ee7b7, 0xc4b5fd, 0xfef08a, 0x34d399],
  },
  amber: {
    skyTop: '#150f24',
    skyMid: '#3a1a2e',
    skyLow: '#853c12',
    ridgeFar: 0x3a1c28,
    ridgeMid: 0x1e2217,
    ridgeNear: 0x0c110b,
    contourHex: 0xfbbf24,
    fogHex: 0xfed7aa,
    rayHex: 0xfde68a,
    wfHex: 0xfef08a,
    kurinjiEmissive: 0x9333ea,
    heroEmissive: 0xfbbf24,
    activeCore: '#fef08a',
    activeTip: '#fbcfe8',
    activeGlow: '#f59e0b',
    doneInk: '#fed7aa',
    futureInk: 'rgba(254, 243, 199, 0.45)',
    lineHex: 0xfbbf24,
    fireflyHexes: [0xfde68a, 0xfbbf24, 0xfb923c, 0xfef08a],
  },
  green: {
    skyTop: '#031518',
    skyMid: '#072a28',
    skyLow: '#0e4537',
    ridgeFar: 0x0c3d34,
    ridgeMid: 0x072922,
    ridgeNear: 0x031712,
    contourHex: 0x4dff91,
    fogHex: 0xa7f3d0,
    rayHex: 0xd1fae5,
    wfHex: 0x6ee7b7,
    kurinjiEmissive: 0x059669,
    heroEmissive: 0x6ee7b7,
    activeCore: '#a7f3d0',
    activeTip: '#fef08a',
    activeGlow: '#10b981',
    doneInk: '#6ee7b7',
    futureInk: 'rgba(209, 250, 229, 0.45)',
    lineHex: 0x6ee7b7,
    fireflyHexes: [0x4dff91, 0xa7f3d0, 0xfde68a, 0x34d399],
  },
};

function stepSpring(sp, target, stiffness, damping, dt) {
  const safeDt = Math.min(0.05, Math.max(0, dt || 0));
  const accel = (target - sp.x) * stiffness - sp.v * damping;
  sp.v += accel * safeDt;
  sp.x += sp.v * safeDt;
  return sp.x;
}

function makeGlowTex(inner, mid, w = 128, h = 128) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d');
  if (!x) return new THREE.CanvasTexture(c);
  x.save();
  x.translate(w * 0.5, h * 0.5);
  x.scale(1, h / w);
  const r = w * 0.48;
  const g = x.createRadialGradient(0, 0, 2, 0, 0, r);
  g.addColorStop(0, inner);
  g.addColorStop(0.42, mid);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.beginPath();
  x.arc(0, 0, r, 0, Math.PI * 2);
  x.fill();
  x.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeStarTex() {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 160;
  const x = c.getContext('2d');
  if (!x) return new THREE.CanvasTexture(c);
  x.translate(80, 80);
  const orb = x.createRadialGradient(0, 0, 0, 0, 0, 46);
  orb.addColorStop(0, 'rgba(255,255,255,1)');
  orb.addColorStop(0.22, 'rgba(254,240,138,0.88)');
  orb.addColorStop(0.5, 'rgba(167,139,250,0.32)');
  orb.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = orb;
  x.fillRect(-80, -80, 160, 160);
  for (let i = 0; i < 4; i++) {
    const len = i < 2 ? 74 : 40;
    const wid = i < 2 ? 2.5 : 1.5;
    x.save();
    x.rotate((i * Math.PI) / 4);
    const lg = x.createLinearGradient(-len, 0, len, 0);
    lg.addColorStop(0, 'rgba(255,255,255,0)');
    lg.addColorStop(0.46, 'rgba(255,255,255,0.85)');
    lg.addColorStop(0.5, '#ffffff');
    lg.addColorStop(0.54, 'rgba(255,255,255,0.85)');
    lg.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = lg;
    x.beginPath();
    x.moveTo(-len, 0);
    x.quadraticCurveTo(0, -wid, len, 0);
    x.quadraticCurveTo(0, wid, -len, 0);
    x.fill();
    x.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* Multi-segment sculpted 5-petal 3D Neelakurinji bell flower + calyx + golden stamens */
function createKurinjiFlowerGeometry() {
  const pos = [];
  const col = [];
  const tri = (ax, ay, az, ar, ag, ab, bx, by, bz, br, bg, bb, cx, cy, cz, cr, cg, cb) => {
    pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    col.push(ar, ag, ab, br, bg, bb, cr, cg, cb);
  };
  const quad = (p0, p1, p2, p3) => {
    tri(...p0, ...p1, ...p2);
    tri(...p0, ...p2, ...p3);
  };

  const PETALS = 5;
  const rings = [
    [0.06, -0.34, 0.28, 0.24, 0.1, 0.58],
    [0.24, -0.02, 0.42, 0.48, 0.3, 0.9],
    [0.54, 0.22, 0.52, 0.68, 0.54, 0.98],
    [0.86, 0.3, 0.22, 0.92, 0.85, 1.0],
  ];

  for (let p = 0; p < PETALS; p++) {
    const aMid = (p / PETALS) * Math.PI * 2;
    const cosM = Math.cos(aMid);
    const sinM = Math.sin(aMid);
    for (let s = 0; s < rings.length - 1; s++) {
      const [r0, z0, hw0, cr0, cg0, cb0] = rings[s];
      const [r1, z1, hw1, cr1, cg1, cb1] = rings[s + 1];
      const c0L = Math.cos(aMid - hw0), s0L = Math.sin(aMid - hw0);
      const c0R = Math.cos(aMid + hw0), s0R = Math.sin(aMid + hw0);
      const c1L = Math.cos(aMid - hw1), s1L = Math.sin(aMid - hw1);
      const c1R = Math.cos(aMid + hw1), s1R = Math.sin(aMid + hw1);
      quad(
        [c0L * r0, s0L * r0, z0, cr0, cg0, cb0],
        [cosM * (r0 * 1.03), sinM * (r0 * 1.03), z0 - 0.03, Math.min(1, cr0 + 0.1), Math.min(1, cg0 + 0.1), cb0],
        [cosM * (r1 * 1.03), sinM * (r1 * 1.03), z1 - 0.035, Math.min(1, cr1 + 0.08), Math.min(1, cg1 + 0.08), cb1],
        [c1L * r1, s1L * r1, z1, cr1, cg1, cb1],
      );
      quad(
        [cosM * (r0 * 1.03), sinM * (r0 * 1.03), z0 - 0.03, Math.min(1, cr0 + 0.1), Math.min(1, cg0 + 0.1), cb0],
        [c0R * r0, s0R * r0, z0, cr0, cg0, cb0],
        [c1R * r1, s1R * r1, z1, cr1, cg1, cb1],
        [cosM * (r1 * 1.03), sinM * (r1 * 1.03), z1 - 0.035, Math.min(1, cr1 + 0.08), Math.min(1, cg1 + 0.08), cb1],
      );
    }
    const [rt, zt, hwt, crt, cgt, cbt] = rings[rings.length - 1];
    tri(
      Math.cos(aMid - hwt) * rt, Math.sin(aMid - hwt) * rt, zt, crt, cgt, cbt,
      Math.cos(aMid + hwt) * rt, Math.sin(aMid + hwt) * rt, zt, crt, cgt, cbt,
      cosM * (rt + 0.14), sinM * (rt + 0.14), zt + 0.02, 0.96, 0.94, 1.0,
    );
    const sepalA = aMid + Math.PI / PETALS;
    tri(
      0, 0, -0.44, 0.06, 0.36, 0.22,
      Math.cos(sepalA - 0.24) * 0.28, Math.sin(sepalA - 0.24) * 0.28, -0.24, 0.14, 0.62, 0.38,
      Math.cos(sepalA + 0.24) * 0.28, Math.sin(sepalA + 0.24) * 0.28, -0.24, 0.14, 0.62, 0.38,
    );
    const stamA = aMid + 0.18;
    const ax = Math.cos(stamA) * 0.22, ay = Math.sin(stamA) * 0.22;
    tri(
      Math.cos(stamA) * 0.05, Math.sin(stamA) * 0.05, -0.06, 0.98, 0.82, 0.34,
      ax - Math.sin(stamA) * 0.04, ay + Math.cos(stamA) * 0.04, 0.28, 1.0, 0.96, 0.72,
      ax + Math.sin(stamA) * 0.04, ay - Math.cos(stamA) * 0.04, 0.28, 1.0, 0.96, 0.72,
    );
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geom.computeVertexNormals();
  return geom;
}

function createSkyTexture(pal) {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const x = c.getContext('2d');
  if (x) {
    const g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, pal.skyTop);
    g.addColorStop(0.55, pal.skyMid);
    g.addColorStop(1, pal.skyLow);
    x.fillStyle = g;
    x.fillRect(0, 0, 4, 256);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createMunnarStudio3D(hostEl, initialPalette) {
  const glCanvas = document.createElement('canvas');
  glCanvas.className = 'stage-gl-layer';
  glCanvas.setAttribute('aria-hidden', 'true');
  hostEl.insertBefore(glCanvas, hostEl.firstChild);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) {
    glCanvas.remove();
    return null;
  }

  let contextLost = false;
  glCanvas.addEventListener('webglcontextlost', (ev) => {
    ev.preventDefault();
    contextLost = true;
    glCanvas.style.display = 'none';
  });

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.24;

  const scene = new THREE.Scene();
  const fog = new THREE.FogExp2(0x061f16, 0.015);
  scene.fog = fog;

  const camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 160);
  camera.position.set(0, 1.8, 22);

  const hemi = new THREE.HemisphereLight(0xd1fae5, 0x04130d, 1.35);
  const keyLight = new THREE.DirectionalLight(0xfef3c7, 1.45);
  keyLight.position.set(-14, 18, 10);
  const rimLight = new THREE.DirectionalLight(0xc4b5fd, 1.75);
  rimLight.position.set(16, 12, -22);
  scene.add(hemi, keyLight, rimLight);

  let curPalKey = PALETTE_PRESETS[initialPalette] ? initialPalette : 'rgb';
  let pal = PALETTE_PRESETS[curPalKey];

  let skyTex = createSkyTexture(pal);
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, depthWrite: false, fog: false });
  const skyMesh = new THREE.Mesh(new THREE.PlaneGeometry(180, 95), skyMat);
  skyMesh.position.set(0, 4, -70);
  skyMesh.renderOrder = -20;
  scene.add(skyMesh);

  /* Layered 3D Western Ghats Tea Ridges + Contour Seams */
  const ridges = [];
  const ridgeDefs = [
    { z: -42, w: 120, baseY: -3.4, amp: 4.5, ph: 0.4, c: pal.ridgeFar },
    { z: -24, w: 94, baseY: -4.8, amp: 3.1, ph: 1.9, c: pal.ridgeMid },
    { z: -9, w: 72, baseY: -5.8, amp: 2.1, ph: 3.2, c: pal.ridgeNear },
  ];
  const evalRidgeY = (normX, rd) => {
    const u = (normX + 1) * 0.5;
    return rd.baseY + (Math.sin(u * Math.PI * 2.6 + rd.ph) * 0.62 + Math.cos(u * Math.PI * 4.8 - rd.ph * 0.7) * 0.38) * rd.amp;
  };
  for (const rd of ridgeDefs) {
    const nx = 64, ny = 10, pos = [], idx = [], cpts = [];
    for (let iy = 0; iy <= ny; iy++) {
      const v = iy / ny;
      for (let ix = 0; ix <= nx; ix++) {
        const u = ix / nx;
        const normX = u * 2 - 1;
        const y = evalRidgeY(normX, rd) * (1 - v) + (-26) * v + Math.sin(v * Math.PI * 6) * 0.16 * (1 - v);
        pos.push(normX * rd.w * 0.5, y, v * 14);
      }
    }
    for (let iy = 0; iy < ny; iy++) {
      for (let ix = 0; ix < nx; ix++) {
        const a = iy * (nx + 1) + ix, b = a + 1, c = a + nx + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    for (let row = 1; row <= 3; row++) {
      const rv = row * 0.16;
      for (let ix = 0; ix < nx; ix++) {
        const u0 = ix / nx, u1 = (ix + 1) / nx;
        const y0 = evalRidgeY(u0 * 2 - 1, rd) * (1 - rv) + (-26) * rv + 0.1;
        const y1 = evalRidgeY(u1 * 2 - 1, rd) * (1 - rv) + (-26) * rv + 0.1;
        cpts.push((u0 * 2 - 1) * rd.w * 0.5, y0, rv * 14 + 0.12, (u1 * 2 - 1) * rd.w * 0.5, y1, rv * 14 + 0.12);
      }
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    rg.setIndex(idx);
    rg.computeVertexNormals();
    const rm = new THREE.MeshStandardMaterial({ color: rd.c, roughness: 0.88, metalness: 0.05 });
    const rmesh = new THREE.Mesh(rg, rm);
    rmesh.position.z = rd.z;

    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(cpts, 3));
    const cm = new THREE.LineBasicMaterial({ color: pal.contourHex, transparent: true, opacity: 0.32 });
    const cline = new THREE.LineSegments(cg, cm);
    cline.position.z = rd.z;
    scene.add(rmesh, cline);
    ridges.push({ meshMat: rm, lineMat: cm });
  }

  /* Soft Textures */
  const fogTex = makeGlowTex('rgba(255,255,255,0.82)', 'rgba(209,250,229,0.34)', 256, 96);
  const rayTex = makeGlowTex('rgba(254,243,199,0.36)', 'rgba(110,231,183,0.14)', 128, 256);
  const fireflyTex = makeGlowTex('rgba(255,255,255,1)', 'rgba(254,240,138,0.68)', 96, 96);
  const starTex = makeStarTex();

  /* Diagonal Volumetric God-Rays + Multi-Depth Light Fog Billows */
  const rays = [];
  const rayGeom = new THREE.PlaneGeometry(13, 44);
  for (let i = 0; i < 4; i++) {
    const rMat = new THREE.MeshBasicMaterial({
      map: rayTex,
      color: pal.rayHex,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
    });
    const rMesh = new THREE.Mesh(rayGeom, rMat);
    const bx = -16 + i * 11;
    rMesh.position.set(bx, 7, -30 + (i % 2) * 10);
    rMesh.rotation.z = -0.3;
    rMesh.scale.set(0.75, 1.3, 1);
    rMesh.renderOrder = 3;
    scene.add(rMesh);
    rays.push({ mesh: rMesh, mat: rMat, bx, ph: i * 1.4 });
  }

  const fogSheets = [];
  const fogGeom = new THREE.PlaneGeometry(42, 12);
  const fogSpecs = [
    { x: -16, y: -1.8, z: -34, sp: 0.48, op: 0.34 },
    { x: 14, y: 0.4, z: -24, sp: -0.38, op: 0.3 },
    { x: -6, y: -2.4, z: -15, sp: 0.34, op: 0.28 },
    { x: 14, y: -1.4, z: -7, sp: -0.28, op: 0.22 },
    { x: -12, y: 1.6, z: -2, sp: 0.24, op: 0.16 },
    { x: 6, y: -2.9, z: 3.5, sp: -0.26, op: 0.16 },
    { x: -8, y: -2.2, z: 5.4, sp: 0.3, op: 0.14 },
    { x: 0, y: 1.9, z: -18, sp: 0.22, op: 0.22 },
  ];
  for (let i = 0; i < fogSpecs.length; i++) {
    const s = fogSpecs[i];
    const fm = new THREE.MeshBasicMaterial({
      map: fogTex,
      color: pal.fogHex,
      transparent: true,
      opacity: s.op,
      depthWrite: false,
      fog: false,
    });
    const fmesh = new THREE.Mesh(fogGeom, fm);
    fmesh.position.set(s.x, s.y, s.z);
    fmesh.renderOrder = s.z > 2 ? 27 : 6;
    scene.add(fmesh);
    fogSheets.push({ mesh: fmesh, mat: fm, bx: s.x, by: s.y, sp: s.sp, op: s.op, ph: i * 0.9 });
  }

  /* 140 Slope Neelakurinji Blossoms + 96 Free-Physics 3D Neelakurinji Blossoms */
  const kGeom = createKurinjiFlowerGeometry();
  const kSlopeMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.3,
    metalness: 0.08,
    emissive: pal.kurinjiEmissive,
    emissiveIntensity: 0.42,
    side: THREE.DoubleSide,
  });
  const kHeroMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.2,
    metalness: 0.12,
    emissive: pal.heroEmissive,
    emissiveIntensity: 0.62,
    side: THREE.DoubleSide,
  });

  const SLOPE_COUNT = 140;
  const HERO_COUNT = 96;
  const slopeInst = new THREE.InstancedMesh(kGeom, kSlopeMat, SLOPE_COUNT);
  const heroInst = new THREE.InstancedMesh(kGeom, kHeroMat, HERO_COUNT);
  slopeInst.frustumCulled = false;
  heroInst.frustumCulled = false;
  heroInst.renderOrder = 22;
  scene.add(slopeInst, heroInst);

  const slopeAnchors = [];
  for (let i = 0; i < SLOPE_COUNT; i++) {
    const rd = ridgeDefs[i % ridgeDefs.length];
    const normX = (((i * 0.6180339) % 1) * 2 - 1) * 0.56;
    const slopeV = 0.03 + ((i * 0.3819) % 1) * 0.24;
    const y = evalRidgeY(normX, rd) * (1 - slopeV) + (-26) * slopeV + 0.38;
    slopeAnchors.push({
      x: normX * rd.w * 0.5,
      y,
      z: rd.z + slopeV * 14 + 0.3,
      s: 0.36 + (i % 5) * 0.08,
      ph: i * 0.77,
    });
  }

  const heroBodies = [];
  for (let i = 0; i < HERO_COUNT; i++) {
    const bokeh = i >= HERO_COUNT - 20;
    const side = i % 2 === 0 ? 1 : -1;
    heroBodies.push({
      x: bokeh ? side * (6.2 + ((i * 0.43) % 1) * 6.5) : (((i * 0.618) % 1) - 0.5) * 34,
      y: -5.2 + ((i * 0.382) % 1) * 14,
      z: bokeh ? (5.2 + (i % 5) * 0.85) : (-20 + ((i * 0.754) % 1) * 24),
      vx: (((i * 0.19) % 1) - 0.5) * 0.9,
      vy: -0.15 + ((i * 0.27) % 1) * 0.3,
      vz: (((i * 0.31) % 1) - 0.5) * 0.6,
      rx: i * 0.7,
      ry: i * 1.1,
      rz: i * 0.4,
      wx: 0.45 + (i % 4) * 0.28,
      wy: 0.55 + (i % 5) * 0.25,
      wz: 0.35 + (i % 3) * 0.3,
      s: bokeh ? (0.34 + (i % 4) * 0.07) : (0.28 + (i % 5) * 0.085),
      bokeh,
    });
  }

  /* 180 Physics Fireflies Weaving Across Fog Layers & 10 Verci Shooting Line-Stars */
  const FCOUNT = 180;
  const fPos = new Float32Array(FCOUNT * 3);
  const fCol = new Float32Array(FCOUNT * 3);
  const fBodies = [];
  for (let i = 0; i < FCOUNT; i++) {
    fBodies.push({
      x: (((i * 0.371) % 1) - 0.5) * 44,
      y: -5 + ((i * 0.713) % 1) * 14.5,
      z: -28 + (i % 19) * 2.05, // spans -28 .. +8.9, crossing all fog layers!
      vx: (((i * 0.17) % 1) - 0.5) * 1.4,
      vy: (((i * 0.29) % 1) - 0.5) * 0.7,
      vz: (((i * 0.41) % 1) - 0.5) * 1.1,
      ph: i * 0.92,
      slot: i,
      sign: i % 2 === 0 ? 1 : -1,
    });
  }
  const fGeom = new THREE.BufferGeometry();
  fGeom.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
  fGeom.setAttribute('color', new THREE.BufferAttribute(fCol, 3));
  const fMat = new THREE.PointsMaterial({
    size: 1.05,
    map: fireflyTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.98,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const fPts = new THREE.Points(fGeom, fMat);
  fPts.frustumCulled = false;
  fPts.renderOrder = 32;
  scene.add(fPts);

  const SCOUNT = 10;
  const sPos = new Float32Array(SCOUNT * 6);
  const sBodies = [];
  for (let i = 0; i < SCOUNT; i++) {
    sBodies.push({
      x: -26 + i * 5.8,
      y: 6.5 + (i % 4) * 2.2,
      z: -42 + (i % 4) * 6,
      vx: (i % 2 === 0 ? 1 : -1) * (10 + (i % 3) * 3.5),
      vy: -(2.8 + (i % 3) * 0.9),
      len: 4.5 + (i % 4) * 1.3,
      life: (i * 0.55) % 3.2,
      maxLife: 3.0 + (i % 3) * 0.8,
    });
  }
  const sGeom = new THREE.BufferGeometry();
  sGeom.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  const sMat = new THREE.LineBasicMaterial({
    color: pal.lineHex,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const sLines = new THREE.LineSegments(sGeom, sMat);
  sLines.frustumCulled = false;
  sLines.renderOrder = 5;
  scene.add(sLines);

  /* 3D Word Constellation System */
  const wireStarGeom = new THREE.BufferGeometry();
  wireStarGeom.setAttribute('position', new THREE.Float32BufferAttribute([
    -1, 0, 0, 1, 0, 0,
    0, -1, 0, 0, 1, 0,
    0, 0, -0.6, 0, 0, 0.6,
    -0.42, -0.42, 0, 0.42, 0.42, 0,
    -0.42, 0.42, 0, 0.42, -0.42, 0,
  ], 3));
  const ringGeom = new THREE.RingGeometry(0.24, 0.31, 28);
  const lyricGroup = new THREE.Group();
  scene.add(lyricGroup);

  const nextLineCanvas = document.createElement('canvas');
  nextLineCanvas.width = 1100;
  nextLineCanvas.height = 128;
  const nextLineCtx = nextLineCanvas.getContext('2d');
  const nextLineTex = new THREE.CanvasTexture(nextLineCanvas);
  nextLineTex.colorSpace = THREE.SRGBColorSpace;
  const nextLineMat = new THREE.MeshBasicMaterial({ map: nextLineTex, transparent: true, opacity: 0.82, depthWrite: false, fog: false });
  const nextLineMesh = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 1.35), nextLineMat);
  nextLineMesh.position.set(0, -1.75, 1.6);
  nextLineMesh.renderOrder = 25;
  lyricGroup.add(nextLineMesh);
  let lastNextStamp = '';

  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = 16;
  measureCanvas.height = 16;
  const measureCtx = measureCanvas.getContext('2d');

  let rig = null;
  let rigStamp = '';

  function disposeRig() {
    if (!rig) return;
    lyricGroup.remove(rig.root);
    rig.disposables.forEach((d) => d.dispose());
    rig = null;
  }

  function paintWordNode(node, state, prog, pulse) {
    const qProg = state === 'active' ? Math.round(prog * 24) : state;
    const key = `${state}|${qProg}|${Math.round(pulse * 8)}|${curPalKey}|${document.fonts ? document.fonts.status : ''}`;
    if (key === node.lastPaintKey) return;
    node.lastPaintKey = key;

    const { ctx, canvas, text, fontPx, fontFamily } = node;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.font = `700 ${fontPx}px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const cx = w * 0.5;
    const cy = h * 0.46;
    const textW = Math.max(40, ctx.measureText(text).width);

    if (state === 'future') {
      ctx.strokeStyle = 'rgba(167, 139, 250, 0.24)';
      ctx.lineWidth = Math.max(2, fontPx * 0.045);
      ctx.strokeText(text, cx, cy);
      ctx.fillStyle = pal.futureInk;
      ctx.fillText(text, cx, cy);
      node.tex.needsUpdate = true;
      return;
    }

    const isActive = state === 'active';
    if (isActive) {
      // Frosted motion-graphics optical highlight halo pill behind active word
      const padX = fontPx * 0.44;
      const padY = fontPx * 0.38;
      const pillW = textW + padX * 2;
      const pillH = fontPx * 1.16 + padY * 0.4;
      const gx = ctx.createLinearGradient(cx - pillW * 0.5, cy - pillH * 0.5, cx + pillW * 0.5, cy + pillH * 0.5);
      gx.addColorStop(0, 'rgba(124, 58, 237, 0.24)');
      gx.addColorStop(0.5, 'rgba(253, 230, 138, 0.22)');
      gx.addColorStop(1, 'rgba(52, 211, 153, 0.24)');
      ctx.save();
      ctx.fillStyle = gx;
      ctx.strokeStyle = 'rgba(253, 230, 138, 0.55)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(cx - pillW * 0.5, cy - pillH * 0.5, pillW, pillH, 22);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Crisp rim outline + atmospheric bloom halo
    ctx.save();
    ctx.strokeStyle = 'rgba(3, 18, 13, 0.9)';
    ctx.lineWidth = Math.max(5, fontPx * 0.14);
    ctx.strokeText(text, cx, cy + 2);
    ctx.strokeStyle = pal.activeGlow;
    ctx.globalAlpha = isActive ? (0.72 + pulse * 0.24) : 0.34;
    ctx.lineWidth = Math.max(3, fontPx * (isActive ? 0.11 : 0.06));
    ctx.strokeText(text, cx, cy);
    ctx.restore();

    // Luxury multi-stop fill + twin diagonal specular sheen sweep
    ctx.save();
    const grad = ctx.createLinearGradient(cx - textW * 0.5, cy - fontPx * 0.45, cx + textW * 0.5, cy + fontPx * 0.45);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.52, isActive ? pal.activeCore : pal.doneInk);
    grad.addColorStop(1, isActive ? pal.activeTip : '#ffffff');
    ctx.fillStyle = grad;
    ctx.globalAlpha = isActive ? 1 : 0.92;
    ctx.fillText(text, cx, cy);

    if (isActive) {
      const sweepX = cx - textW * 0.75 + textW * 1.5 * prog;
      const beamW = Math.max(34, fontPx * 0.65);
      const sheen = ctx.createLinearGradient(sweepX - beamW, cy - fontPx * 0.4, sweepX + beamW, cy + fontPx * 0.4);
      sheen.addColorStop(0, 'rgba(255,255,255,0)');
      sheen.addColorStop(0.42, 'rgba(255,255,255,0.96)');
      sheen.addColorStop(0.58, 'rgba(253,230,138,0.88)');
      sheen.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();

    if (isActive) {
      const barW = Math.max(18, textW * Math.max(0.18, prog));
      ctx.save();
      ctx.fillStyle = pal.activeCore;
      ctx.beginPath();
      ctx.roundRect(cx - textW * 0.5, cy + fontPx * 0.55, barW, Math.max(5, fontPx * 0.065), 4);
      ctx.fill();
      ctx.restore();
    }

    node.tex.needsUpdate = true;
  }

  function buildRig(words, aspect) {
    disposeRig();
    if (!words || !words.length || !measureCtx) return null;

    const fontFamily = '"Cormorant Garamond", "Malayalam", "Plus Jakarta Sans", Georgia, serif';
    const basePx = 104;
    const worldPerPx = 0.0112;
    const maxRowPx = Math.max(660, Math.round(1320 * Math.min(1.06, Math.max(0.65, aspect * 0.56))));

    let fontPx = basePx;
    let rows = [];
    for (let pass = 0; pass < 2; pass++) {
      measureCtx.font = `700 ${fontPx}px ${fontFamily}`;
      rows = [];
      let curPieces = [];
      let curW = 0;
      const gap = Math.round(fontPx * 0.42);
      for (const wordText of words) {
        const clean = String(wordText || '').trim();
        if (!clean) continue;
        const w = Math.max(28, Math.ceil(measureCtx.measureText(clean).width));
        const needed = (curPieces.length ? gap : 0) + w;
        if (curPieces.length && curW + needed > maxRowPx) {
          rows.push({ pieces: curPieces, totalW: curW });
          curPieces = [{ text: clean, pxW: w, x: 0 }];
          curW = w;
        } else {
          const sx = curPieces.length ? curW + gap : 0;
          curPieces.push({ text: clean, pxW: w, x: sx });
          curW = sx + w;
        }
      }
      if (curPieces.length) rows.push({ pieces: curPieces, totalW: curW });
      if (rows.length <= 2 || pass === 1) break;
      fontPx = Math.max(62, Math.floor(fontPx * (2.1 / rows.length)));
    }
    if (!rows.length) return null;

    const root = new THREE.Group();
    const disposables = [];
    const nodes = [];
    const anchors = [];
    const rowH = fontPx * worldPerPx * 1.56;
    const totalRowsH = (rows.length - 1) * rowH;
    let gIdx = 0;

    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      const rowCenter = row.totalW * 0.5;
      const rowY = 1.45 + totalRowsH * 0.5 - r * rowH;

      for (const piece of row.pieces) {
        const cw = Math.min(1024, Math.max(256, Math.ceil((piece.pxW + fontPx * 1.35) / 8) * 8));
        const ch = Math.min(512, Math.max(200, Math.ceil((fontPx * 2.2) / 8) * 8));
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;

        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        disposables.push(tex);

        const pGeom = new THREE.PlaneGeometry(cw * worldPerPx, ch * worldPerPx);
        disposables.push(pGeom);

        const frontMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide });
        const bevelMat = new THREE.MeshBasicMaterial({ map: tex, color: pal.heroEmissive, transparent: true, opacity: 0.48, depthWrite: false, fog: false, side: THREE.DoubleSide });
        const shadowMat = new THREE.MeshBasicMaterial({ map: tex, color: pal.ridgeNear, transparent: true, opacity: 0.55, depthWrite: false, fog: false, side: THREE.DoubleSide });
        disposables.push(frontMat, bevelMat, shadowMat);

        const frontMesh = new THREE.Mesh(pGeom, frontMat);
        frontMesh.renderOrder = 28;
        const bevelMesh = new THREE.Mesh(pGeom, bevelMat);
        bevelMesh.position.set(0.055, -0.055, -0.16);
        bevelMesh.renderOrder = 27;
        const shadowMesh = new THREE.Mesh(pGeom, shadowMat);
        shadowMesh.position.set(0.11, -0.11, -0.32);
        shadowMesh.renderOrder = 26;

        const starOffsetY = -fontPx * worldPerPx * 0.72;
        const starWireMat = new THREE.LineBasicMaterial({ color: pal.lineHex, transparent: true, opacity: 0.6 });
        const starWire = new THREE.LineSegments(wireStarGeom, starWireMat);
        starWire.position.set(0, starOffsetY, -0.04);
        starWire.scale.setScalar(0.24);
        starWire.renderOrder = 30;

        const starSpriteMat = new THREE.SpriteMaterial({
          map: starTex,
          color: 0xffffff,
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        });
        const starSprite = new THREE.Sprite(starSpriteMat);
        starSprite.position.set(0, starOffsetY, -0.02);
        starSprite.scale.setScalar(0.75);
        starSprite.renderOrder = 31;

        const ringMat = new THREE.MeshBasicMaterial({
          color: pal.lineHex,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const ringMesh = new THREE.Mesh(ringGeom, ringMat);
        ringMesh.position.set(0, starOffsetY, -0.04);
        ringMesh.renderOrder = 29;
        disposables.push(starWireMat, starSpriteMat, ringMat);

        const bx = (piece.x + piece.pxW * 0.5 - rowCenter) * worldPerPx;
        const arcDip = -Math.pow(Math.min(1.4, Math.abs(bx) / 8.5), 2) * 0.34;
        const waveY = Math.sin(gIdx * 1.18 + r * 0.8) * 0.24;
        const by = rowY + arcDip + waveY;
        const bz = 1.9 + Math.cos(gIdx * 1.35) * 1.15 - Math.abs(bx) * 0.08;

        const grp = new THREE.Group();
        grp.position.set(bx, by, bz);
        grp.add(shadowMesh, bevelMesh, frontMesh, starWire, starSprite, ringMesh);
        root.add(grp);
        anchors.push(new THREE.Vector3(bx, by + starOffsetY, bz - 0.04));

        const node = {
          idx: gIdx,
          grp,
          bevelMat,
          starWire,
          starWireMat,
          starSprite,
          starSpriteMat,
          ringMesh,
          ringMat,
          canvas,
          ctx,
          tex,
          fontPx,
          fontFamily,
          text: piece.text,
          bx,
          by,
          bz,
          lastPaintKey: '',
          sp: {
            scale: { x: 0.7, v: 0 },
            lift: { x: -1.1, v: 0 },
            zPush: { x: -4.2 - (gIdx % 3) * 0.8, v: 0 },
            tiltX: { x: 0.42, v: 0 },
            tiltY: { x: (gIdx % 2 === 0 ? -1 : 1) * 0.48, v: 0 },
            tiltZ: { x: (gIdx % 2 === 0 ? -1 : 1) * 0.16, v: 0 },
            star: { x: 0.4, v: 0 },
          },
        };
        paintWordNode(node, 'future', 0, 0);
        nodes.push(node);
        gIdx++;
      }
    }

    if (!nodes.length) {
      disposables.forEach((d) => d.dispose());
      return null;
    }

    let curvePts;
    const fracs = [];
    if (anchors.length === 1) {
      const a = anchors[0];
      curvePts = new THREE.CatmullRomCurve3([
        new THREE.Vector3(a.x - 3.4, a.y - 0.25, a.z - 0.3),
        a.clone(),
        new THREE.Vector3(a.x + 3.4, a.y + 0.25, a.z - 0.3),
      ]).getPoints(120);
      fracs.push(0.5);
    } else {
      curvePts = new THREE.CatmullRomCurve3(anchors, false, 'centripetal', 0.45).getPoints(120);
      for (let i = 0; i < anchors.length; i++) fracs.push(i / (anchors.length - 1));
    }

    const baseCG = new THREE.BufferGeometry().setFromPoints(curvePts);
    const litCG = new THREE.BufferGeometry().setFromPoints(curvePts);
    litCG.setDrawRange(0, 0);
    const baseCM = new THREE.LineBasicMaterial({ color: pal.fogHex, transparent: true, opacity: 0.32 });
    const litCM = new THREE.LineBasicMaterial({ color: pal.lineHex, transparent: true, opacity: 0.98, blending: THREE.AdditiveBlending });
    const baseLine = new THREE.Line(baseCG, baseCM);
    const litLine = new THREE.Line(litCG, litCM);
    baseLine.frustumCulled = false;
    litLine.frustumCulled = false;
    baseLine.renderOrder = 24;
    litLine.renderOrder = 25;

    const travMat = new THREE.SpriteMaterial({
      map: starTex,
      color: pal.lineHex,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const travSprite = new THREE.Sprite(travMat);
    travSprite.scale.setScalar(1.25);
    travSprite.renderOrder = 33;
    disposables.push(baseCG, litCG, baseCM, litCM, travMat);
    root.add(baseLine, litLine, travSprite);

    lyricGroup.add(root);
    return { root, nodes, litLine, curvePts, fracs, travSprite, disposables };
  }

  const dummy = new THREE.Object3D();
  const tmpCol = new THREE.Color();
  const camX = { x: 0, v: 0 };
  const camY = { x: 1.8, v: 0 };
  const camZ = { x: 22, v: 0 };
  const bankY = { x: 0, v: 0 };
  const bankX = { x: 0, v: 0 };

  if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      rigStamp = '';
      lastNextStamp = '';
    });
  }

  function applyPalette(key) {
    const nextKey = PALETTE_PRESETS[key] ? key : 'rgb';
    if (nextKey === curPalKey) return;
    curPalKey = nextKey;
    pal = PALETTE_PRESETS[curPalKey];
    const prevSky = skyTex;
    skyTex = createSkyTexture(pal);
    skyMat.map = skyTex;
    skyMat.needsUpdate = true;
    prevSky.dispose();
    fog.color.setHex(pal.ridgeFar);
    kSlopeMat.emissive.setHex(pal.kurinjiEmissive);
    kHeroMat.emissive.setHex(pal.heroEmissive);
    sMat.color.setHex(pal.lineHex);
    const cols = [pal.ridgeFar, pal.ridgeMid, pal.ridgeNear];
    ridges.forEach((r, idx) => {
      r.meshMat.color.setHex(cols[idx]);
      r.lineMat.color.setHex(pal.contourHex);
    });
    fogSheets.forEach((f) => f.mat.color.setHex(pal.fogHex));
    rays.forEach((r) => r.mat.color.setHex(pal.rayHex));
    rigStamp = '';
    lastNextStamp = '';
  }

  let curW = 640;
  let curH = 360;
  function setSize(w, h) {
    if (contextLost) return;
    curW = Math.max(240, w || 640);
    curH = Math.max(160, h || 360);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(curW, curH, false);
    camera.aspect = curW / curH;
    camera.updateProjectionMatrix();
    rigStamp = '';
  }

  function setVisible(vis) {
    if (contextLost) return;
    glCanvas.style.display = vis ? 'block' : 'none';
  }

  function update(st) {
    if (contextLost) return;
    const t = st.songTime || 0;
    const dt = Math.min(0.05, Math.max(0.001, st.dt || 0.016));
    const bass = clamp01(st.bass || 0);
    const energy = clamp01(st.energy || 0);
    const reduced = !!st.reduced;
    const words = st.words || [];
    const activeIdx = Math.min(Math.max(0, words.length - 1), st.activeWordIdx || 0);
    const lineProg = clamp01(st.lineProgress || 0);
    const fontKey = document.fonts ? document.fonts.status : '';
    const lineKey = `${words.join('|')}|${curPalKey}|${Math.round(camera.aspect * 12)}|${fontKey}`;

    if (lineKey !== rigStamp) {
      rigStamp = lineKey;
      rig = buildRig(words, camera.aspect);
    }

    // Track active word X gently with cinema camera dolly + bass breath
    const activeNode = rig && rig.nodes[activeIdx];
    const focusX = activeNode ? activeNode.bx * 0.28 : 0;
    if (!reduced) {
      stepSpring(camX, focusX + Math.sin(t * 0.42) * 1.4, 20, 7, dt);
      stepSpring(camY, 1.85 + Math.cos(t * 0.34) * 0.65 + bass * 0.45, 22, 7.5, dt);
      stepSpring(camZ, 21.5 - bass * 1.6, 30, 9, dt);
    }
    camera.position.set(camX.x, camY.x, camZ.x);
    camera.lookAt(camX.x * 0.35, 1.05, -10);

    // Light fog sheets & god rays
    for (const r of rays) {
      r.mesh.position.x = r.bx + Math.sin(t * 0.25 + r.ph) * 2.1;
      r.mat.opacity = 0.24 + bass * 0.22;
    }
    for (const f of fogSheets) {
      const span = 50;
      const wx = ((((f.bx + t * f.sp) % span) + span) % span) - span * 0.5;
      f.mesh.position.set(wx, f.by + Math.sin(t * 0.42 + f.ph) * 0.55, f.mesh.position.z);
      f.mat.opacity = f.op * (0.85 + bass * 0.4);
    }

    // Slope + Free-tumbling physics 3D Neelakurinji flowers
    for (let i = 0; i < slopeAnchors.length; i++) {
      const a = slopeAnchors[i];
      const sw = Math.sin(t * 1.5 + a.ph) * (0.2 + bass * 0.24);
      dummy.position.set(a.x, a.y + Math.sin(t * 0.9 + a.ph) * 0.06, a.z);
      dummy.rotation.set(-0.4 + sw, a.ph + sw * 0.5, sw * 0.8);
      dummy.scale.setScalar(a.s);
      dummy.updateMatrix();
      slopeInst.setMatrixAt(i, dummy.matrix);
    }
    slopeInst.instanceMatrix.needsUpdate = true;

    const linDrag = Math.exp(-0.88 * dt);
    const wind = 0.72 + bass * 1.55;
    for (let i = 0; i < heroBodies.length; i++) {
      const k = heroBodies[i];
      if (!reduced) {
        k.vx = (k.vx + Math.sin(t * 0.8 + k.y * 0.3 + i) * 1.5 * wind * dt) * linDrag;
        k.vy = (k.vy + (-0.14 + Math.cos(t * 0.95 + k.x * 0.26) * 0.75 + bass * 0.9) * dt) * linDrag;
        k.vz = (k.vz + Math.cos(t * 0.65 + k.z * 0.22 + i) * 1.25 * wind * dt) * linDrag;
        k.x += k.vx * dt;
        k.y += k.vy * dt;
        k.z += k.vz * dt;
        k.rx += (k.wx + Math.sin(t * 1.2 + i) * 0.35) * dt;
        k.ry += (k.wy + bass * 0.5) * dt;
        k.rz += (k.wz + bass * 0.8) * dt;
        if (k.bokeh && Math.abs(k.x) < 5.6 && k.y > -2 && k.y < 5) k.vx += (k.x >= 0 ? 1 : -1) * 4 * dt;
        if (k.x < -19) k.x = 19; else if (k.x > 19) k.x = -19;
        if (k.y < -6) k.y = 10.5; else if (k.y > 11) k.y = -5.5;
        if (k.z < -21) k.z = 7.5; else if (k.z > 8.5) k.z = -20;
      }
      dummy.position.set(k.x, k.y, k.z);
      dummy.rotation.set(k.rx, k.ry, k.rz);
      dummy.scale.setScalar(k.s * (0.9 + bass * 0.22));
      dummy.updateMatrix();
      heroInst.setMatrixAt(i, dummy.matrix);
    }
    heroInst.instanceMatrix.needsUpdate = true;

    // 180 Fireflies weaving across light fog depths
    const fDrag = Math.exp(-1.1 * dt);
    const gust = 0.85 + bass * 2.2;
    fMat.size = 0.96 + bass * 0.42;
    for (let i = 0; i < FCOUNT; i++) {
      const b = fBodies[i];
      if (!reduced) {
        b.vx = (b.vx + Math.sin(b.y * 0.36 + t * 1.15 + b.ph) * 2.2 * b.sign * gust * dt) * fDrag;
        b.vy = (b.vy + (Math.cos(b.x * 0.25 + t + b.ph) * 1.45 + 0.14 * gust) * dt) * fDrag;
        b.vz = (b.vz + Math.sin(b.x * 0.22 - t * 0.9 + b.ph) * 1.85 * dt) * fDrag;
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        if (b.x < -22) b.x = 22; else if (b.x > 22) b.x = -22;
        if (b.y < -5.5) b.y = 10; else if (b.y > 10.5) b.y = -5;
        if (b.z < -28) b.z = 9.5; else if (b.z > 9.8) b.z = -27;
      }
      fPos[i * 3] = b.x; fPos[i * 3 + 1] = b.y; fPos[i * 3 + 2] = b.z;
      const glow = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 3.4 + b.ph)) + bass * 0.35;
      tmpCol.setHex(pal.fireflyHexes[b.slot % pal.fireflyHexes.length]).multiplyScalar(clamp01(glow));
      fCol[i * 3] = tmpCol.r; fCol[i * 3 + 1] = tmpCol.g; fCol[i * 3 + 2] = tmpCol.b;
    }
    fGeom.getAttribute('position').needsUpdate = true;
    fGeom.getAttribute('color').needsUpdate = true;

    // Shooting Line-Stars across sky
    for (let i = 0; i < SCOUNT; i++) {
      const s = sBodies[i];
      if (!reduced) {
        s.life += dt;
        s.x += s.vx * (1 + bass * 0.6) * dt;
        s.y += s.vy * (1 + bass * 0.6) * dt;
        if (s.life >= s.maxLife || s.y < -2 || Math.abs(s.x) > 40) {
          s.life = 0;
          s.x = (s.vx > 0 ? -1 : 1) * (15 + (i * 5) % 16);
          s.y = 7.5 + (i % 4) * 1.9;
        }
      }
      const norm = Math.hypot(s.vx, s.vy) || 1;
      const trailScale = Math.sin(clamp01(s.life / s.maxLife) * Math.PI);
      const len = s.len * (0.4 + trailScale * 0.85);
      sPos[i * 6] = s.x; sPos[i * 6 + 1] = s.y; sPos[i * 6 + 2] = s.z;
      sPos[i * 6 + 3] = s.x - (s.vx / norm) * len;
      sPos[i * 6 + 4] = s.y - (s.vy / norm) * len;
      sPos[i * 6 + 5] = s.z;
    }
    sGeom.getAttribute('position').needsUpdate = true;

    // 3D Lyric Bank + Word Springs + Verci Line-Star Trajectory
    if (!reduced) {
      stepSpring(bankY, Math.sin(t * 0.5) * 0.085 + camX.x * 0.015, 28, 8, dt);
      stepSpring(bankX, Math.cos(t * 0.38) * 0.048 - bass * 0.055, 28, 8, dt);
    }
    lyricGroup.rotation.set(bankX.x, bankY.x, 0);
    lyricGroup.position.set(-camX.x * 0.1, bass * 0.14, bass * 0.32);

    if (rig) {
      const perWordSpan = 1 / Math.max(1, rig.nodes.length);
      const wordProg = clamp01((lineProg - activeIdx * perWordSpan) / perWordSpan);
      let litFrac = 0;
      for (let i = 0; i < rig.nodes.length; i++) {
        const n = rig.nodes[i];
        const isAct = i === activeIdx;
        const isPast = i < activeIdx;
        const wf = rig.fracs[i];
        if (isAct) {
          const nf = rig.fracs[Math.min(rig.nodes.length - 1, i + 1)];
          litFrac = wf + (nf - wf) * (wordProg * 0.72);
        } else if (isPast) {
          litFrac = Math.max(litFrac, wf);
        }

        const state = isAct ? 'active' : (isPast ? 'past' : 'future');
        paintWordNode(n, state, isAct ? wordProg : 1, Math.max(bass, energy));

        const tScale = isAct ? (1.22 + bass * 0.16) : (isPast ? 1.02 : 0.9);
        const tLift = isAct ? (Math.sin(wordProg * Math.PI) * 0.38) : (isPast ? 0.04 : -0.14);
        const tZ = isAct ? (2.25 + bass * 1.05) : (isPast ? 0.25 : -1.1);
        const tTiltY = isAct ? (Math.cos(wordProg * Math.PI) * 0.22 * (i % 2 === 0 ? 1 : -1)) : (isPast ? Math.sin(t + i) * 0.05 : 0.14 * (i % 2 === 0 ? 1 : -1));
        const tTiltX = isAct ? (-0.14 * Math.sin(wordProg * Math.PI)) : (isPast ? 0 : 0.09);
        const tTiltZ = isAct ? (Math.sin((i + 1) * 1.7) * 0.075) : 0;
        const tStar = isAct ? (1.65 + Math.sin(wordProg * Math.PI) * 0.9 + bass * 0.65) : (isPast ? 0.9 : 0.36);

        const sp = n.sp;
        if (!reduced) {
          stepSpring(sp.scale, tScale, 250, 12.5, dt);
          stepSpring(sp.lift, tLift, 210, 13, dt);
          stepSpring(sp.zPush, tZ, 190, 12.5, dt);
          stepSpring(sp.tiltX, tTiltX, 165, 13, dt);
          stepSpring(sp.tiltY, tTiltY, 155, 12.5, dt);
          stepSpring(sp.tiltZ, tTiltZ, 175, 13.5, dt);
          stepSpring(sp.star, tStar, 260, 12, dt);
        }

        const floatY = reduced ? 0 : Math.sin(t * 1.7 + i * 0.9) * 0.085;
        n.grp.position.set(n.bx, n.by + sp.lift.x + floatY, n.bz + sp.zPush.x);
        n.grp.rotation.set(sp.tiltX.x, sp.tiltY.x, sp.tiltZ.x);
        n.grp.scale.setScalar(Math.max(0.28, sp.scale.x));

        n.bevelMat.opacity = isAct ? 0.56 : (isPast ? 0.34 : 0.14);
        const sRot = t * (isAct ? 2.6 : 0.65) + i;
        n.starWire.rotation.set(sRot * 0.4, sRot, sRot * 0.25);
        n.starWire.scale.setScalar(0.22 * sp.star.x);
        n.starWireMat.opacity = isAct ? 0.98 : (isPast ? 0.72 : 0.26);
        n.starSprite.scale.setScalar(isAct ? (1.28 + bass * 0.35) : (isPast ? 0.62 : 0.34));
        n.starSpriteMat.opacity = isAct ? 0.95 : (isPast ? 0.52 : 0.18);

        if (isAct && wordProg < 0.78) {
          const rp = wordProg / 0.78;
          n.ringMesh.visible = true;
          n.ringMesh.scale.setScalar(0.65 + rp * 2.9);
          n.ringMat.opacity = (1 - rp) * 0.78;
        } else {
          n.ringMesh.visible = false;
        }
      }

      const drawCount = Math.min(rig.curvePts.length, Math.max(0, Math.round(clamp01(litFrac) * rig.curvePts.length)));
      rig.litLine.geometry.setDrawRange(0, drawCount);
      if (drawCount > 0) {
        rig.travSprite.visible = true;
        rig.travSprite.position.copy(rig.curvePts[Math.min(rig.curvePts.length - 1, drawCount - 1)]);
        rig.travSprite.scale.setScalar(1.0 + bass * 0.85);
      } else {
        rig.travSprite.visible = false;
      }
    }

    // Next-line preview float plane
    const nextText = String(st.nextText || '');
    const nextStamp = `${nextText}|${curPalKey}|${fontKey}`;
    if (nextStamp !== lastNextStamp && nextLineCtx) {
      lastNextStamp = nextStamp;
      nextLineCtx.clearRect(0, 0, nextLineCanvas.width, nextLineCanvas.height);
      if (nextText) {
        nextLineCtx.font = '600 38px "Plus Jakarta Sans", "Inter", sans-serif';
        nextLineCtx.textAlign = 'center';
        nextLineCtx.textBaseline = 'middle';
        nextLineCtx.fillStyle = pal.futureInk;
        nextLineCtx.fillText(nextText, nextLineCanvas.width * 0.5, nextLineCanvas.height * 0.5, nextLineCanvas.width * 0.92);
      }
      nextLineTex.needsUpdate = true;
    }
    nextLineMesh.visible = !!nextText;

    renderer.render(scene, camera);
  }

  return {
    setSize,
    setVisible,
    setPalette: applyPalette,
    update,
    dispose() {
      disposeRig();
      renderer.dispose();
      glCanvas.remove();
    },
  };
}
