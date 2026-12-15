import * as THREE from 'three';

// src/components/visualizer/kerala/keralaThreeGeometry.ts
// Procedural 3D geometries and optical textures for Kerala Munnar: multi-segment curved 5-petal
// Neelakurinji bell blossoms, terraced tea ridges, curved Attukad waterfall ribbon, volumetric god-rays,
// crisp Verci-style 3D wireframe Line Stars, and soft bioluminescent firefly sprites.

/** Evaluates a smooth undulating Munnar ridge crest height in world units along normalized X in [-1, 1]. */
export const evaluateMunnarRidgeHeight = (
    normX: number,
    baseY: number,
    ampY: number,
    freqA: number,
    freqB: number,
    phase: number,
): number => {
    const u = (normX + 1) * 0.5;
    const hill = Math.sin(u * Math.PI * freqA + phase) * 0.62
        + Math.cos(u * Math.PI * freqB - phase * 0.7) * 0.38;
    return baseY + hill * ampY;
};

/** Builds a sculpted 3D terraced Western Ghats hill mesh plus undulating tea-contour line positions. */
export const buildMunnarRidgeGeometry = (params: {
    width: number;
    depthSpan: number;
    baseY: number;
    bottomY: number;
    ampY: number;
    freqA: number;
    freqB: number;
    phase: number;
    terraceRows: number;
}): { terrain: THREE.BufferGeometry; contours: THREE.BufferGeometry } => {
    const segX = 84;
    const segY = 16;
    const positions: number[] = [];
    const indices: number[] = [];

    for (let iy = 0; iy <= segY; iy += 1) {
        const v = iy / segY;
        for (let ix = 0; ix <= segX; ix += 1) {
            const u = ix / segX;
            const normX = u * 2 - 1;
            const x = normX * params.width * 0.5;
            const crestY = evaluateMunnarRidgeHeight(normX, params.baseY, params.ampY, params.freqA, params.freqB, params.phase);
            const terraceRipple = Math.sin(v * Math.PI * params.terraceRows * 2) * 0.18 * (1 - v);
            const y = crestY * (1 - v) + params.bottomY * v + terraceRipple;
            const z = v * params.depthSpan;
            positions.push(x, y, z);
        }
    }

    const rowStride = segX + 1;
    for (let iy = 0; iy < segY; iy += 1) {
        for (let ix = 0; ix < segX; ix += 1) {
            const a = iy * rowStride + ix;
            const b = a + 1;
            const c = a + rowStride;
            const d = c + 1;
            indices.push(a, c, b, b, c, d);
        }
    }

    const terrain = new THREE.BufferGeometry();
    terrain.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    terrain.setIndex(indices);
    terrain.computeVertexNormals();

    const contourPts: number[] = [];
    for (let row = 1; row <= params.terraceRows; row += 1) {
        const v = (row / (params.terraceRows + 2)) * 0.72;
        for (let ix = 0; ix < segX; ix += 1) {
            const u0 = ix / segX;
            const u1 = (ix + 1) / segX;
            const x0 = (u0 * 2 - 1) * params.width * 0.5;
            const x1 = (u1 * 2 - 1) * params.width * 0.5;
            const y0 = evaluateMunnarRidgeHeight(u0 * 2 - 1, params.baseY, params.ampY, params.freqA, params.freqB, params.phase) * (1 - v) + params.bottomY * v + 0.08;
            const y1 = evaluateMunnarRidgeHeight(u1 * 2 - 1, params.baseY, params.ampY, params.freqA, params.freqB, params.phase) * (1 - v) + params.bottomY * v + 0.08;
            const z = v * params.depthSpan + 0.12;
            contourPts.push(x0, y0, z, x1, y1, z);
        }
    }
    const contours = new THREE.BufferGeometry();
    contours.setAttribute('position', new THREE.Float32BufferAttribute(contourPts, 3));

    return { terrain, contours };
};

/**
 * Sculpts a genuine multi-segment curved 3D 5-petal Neelakurinji (Strobilanthes kunthiana) bell flower:
 * deep violet ribbed bell tube arching outward across 3 corolla segments into luminous periwinkle petal tips,
 * backed by an emerald calyx cup and 5 glowing golden stamen anthers.
 */
export const createNeelakurinjiFlowerGeometry = (): THREE.BufferGeometry => {
    const positions: number[] = [];
    const colors: number[] = [];

    const pushTri = (
        ax: number, ay: number, az: number, ar: number, ag: number, ab: number,
        bx: number, by: number, bz: number, br: number, bg: number, bb: number,
        cx: number, cy: number, cz: number, cr: number, cg: number, cb: number,
    ) => {
        positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
        colors.push(ar, ag, ab, br, bg, bb, cr, cg, cb);
    };

    const pushQuad = (
        p0: [number, number, number, number, number, number],
        p1: [number, number, number, number, number, number],
        p2: [number, number, number, number, number, number],
        p3: [number, number, number, number, number, number],
    ) => {
        pushTri(...p0, ...p1, ...p2);
        pushTri(...p0, ...p2, ...p3);
    };

    const PETALS = 5;
    // Radial segments defining cupped bell flare: [radius, zHeight, halfAngleWidth, r, g, b]
    const rings: Array<[number, number, number, number, number, number]> = [
        [0.06, -0.34, 0.28, 0.22, 0.10, 0.56], // Deep indigo-violet base tube
        [0.24, -0.02, 0.42, 0.45, 0.28, 0.88], // Swelling corolla belly
        [0.54, 0.22, 0.52, 0.66, 0.52, 0.98],  // Flared petal mid-lobe
        [0.86, 0.30, 0.22, 0.88, 0.82, 1.0],   // Pearl-lavender petal tip arch
    ];

    for (let p = 0; p < PETALS; p += 1) {
        const aMid = (p / PETALS) * Math.PI * 2;
        const cosM = Math.cos(aMid);
        const sinM = Math.sin(aMid);

        for (let s = 0; s < rings.length - 1; s += 1) {
            const cur = rings[s];
            const nxt = rings[s + 1];
            const [r0, z0, hw0, cr0, cg0, cb0] = cur;
            const [r1, z1, hw1, cr1, cg1, cb1] = nxt;

            const c0L = Math.cos(aMid - hw0);
            const s0L = Math.sin(aMid - hw0);
            const c0R = Math.cos(aMid + hw0);
            const s0R = Math.sin(aMid + hw0);
            const c1L = Math.cos(aMid - hw1);
            const s1L = Math.sin(aMid - hw1);
            const c1R = Math.cos(aMid + hw1);
            const s1R = Math.sin(aMid + hw1);

            // Cup center ridge (slightly raised along petal midrib for real 3D curvature)
            const ribZ0 = z0 - 0.03;
            const ribZ1 = z1 - 0.035;

            pushQuad(
                [c0L * r0, s0L * r0, z0, cr0, cg0, cb0],
                [cosM * (r0 * 1.03), sinM * (r0 * 1.03), ribZ0, Math.min(1, cr0 + 0.1), Math.min(1, cg0 + 0.1), cb0],
                [cosM * (r1 * 1.03), sinM * (r1 * 1.03), ribZ1, Math.min(1, cr1 + 0.08), Math.min(1, cg1 + 0.08), cb1],
                [c1L * r1, s1L * r1, z1, cr1, cg1, cb1],
            );
            pushQuad(
                [cosM * (r0 * 1.03), sinM * (r0 * 1.03), ribZ0, Math.min(1, cr0 + 0.1), Math.min(1, cg0 + 0.1), cb0],
                [c0R * r0, s0R * r0, z0, cr0, cg0, cb0],
                [c1R * r1, s1R * r1, z1, cr1, cg1, cb1],
                [cosM * (r1 * 1.03), sinM * (r1 * 1.03), ribZ1, Math.min(1, cr1 + 0.08), Math.min(1, cg1 + 0.08), cb1],
            );
        }

        // Pointed lavender petal crown cap
        const tipRing = rings[rings.length - 1];
        const [rt, zt, hwt, crt, cgt, cbt] = tipRing;
        pushTri(
            Math.cos(aMid - hwt) * rt, Math.sin(aMid - hwt) * rt, zt, crt, cgt, cbt,
            Math.cos(aMid + hwt) * rt, Math.sin(aMid + hwt) * rt, zt, crt, cgt, cbt,
            cosM * (rt + 0.14), sinM * (rt + 0.14), zt + 0.02, 0.96, 0.94, 1.0,
        );

        // Emerald calyx sepal blade behind the bell throat
        const sepalA = aMid + Math.PI / PETALS;
        pushTri(
            0, 0, -0.44, 0.06, 0.36, 0.22,
            Math.cos(sepalA - 0.24) * 0.28, Math.sin(sepalA - 0.24) * 0.28, -0.24, 0.14, 0.62, 0.38,
            Math.cos(sepalA + 0.24) * 0.28, Math.sin(sepalA + 0.24) * 0.28, -0.24, 0.14, 0.62, 0.38,
        );
        pushTri(
            Math.cos(sepalA - 0.24) * 0.28, Math.sin(sepalA - 0.24) * 0.28, -0.24, 0.14, 0.62, 0.38,
            Math.cos(sepalA) * 0.44, Math.sin(sepalA) * 0.44, -0.14, 0.24, 0.78, 0.48,
            Math.cos(sepalA + 0.24) * 0.28, Math.sin(sepalA + 0.24) * 0.28, -0.24, 0.14, 0.62, 0.38,
        );

        // Glowing golden-ivory curved stamen filament extending from inner throat
        const stamA = aMid + 0.18;
        const bx = Math.cos(stamA) * 0.05;
        const by = Math.sin(stamA) * 0.05;
        const ax = Math.cos(stamA) * 0.22;
        const ay = Math.sin(stamA) * 0.22;
        pushTri(
            bx, by, -0.08, 0.98, 0.82, 0.34,
            ax - Math.sin(stamA) * 0.04, ay + Math.cos(stamA) * 0.04, 0.28, 1.0, 0.96, 0.72,
            ax + Math.sin(stamA) * 0.04, ay - Math.cos(stamA) * 0.04, 0.28, 1.0, 0.96, 0.72,
        );
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geom.computeVertexNormals();
    return geom;
};

/** Builds a tapering curved 3D cascade ribbon for the Attukad cliff waterfall instead of a flat slab. */
export const buildWaterfallCascadeGeometry = (): THREE.BufferGeometry => {
    const segW = 8;
    const segH = 22;
    const geom = new THREE.PlaneGeometry(3.2, 16.5, segW, segH);
    const pos = geom.getAttribute('position');
    for (let i = 0; i < pos.count; i += 1) {
        const y = pos.getY(i);
        const t = (8.25 - y) / 16.5; // 0 = crest top, 1 = mist pool bottom
        // Gradually fan wider into mist near pool bottom & step slightly forward over rock ledges
        const flare = 0.55 + t * 0.85;
        const ledgeStep = Math.sin(t * Math.PI * 3.5) * 0.32 + t * t * 1.4;
        pos.setX(i, pos.getX(i) * flare + Math.sin(t * 2.4) * 0.35);
        pos.setZ(i, ledgeStep);
    }
    pos.needsUpdate = true;
    geom.computeVertexNormals();
    return geom;
};

/** Creates a scrolling vertical frothy silver cascade texture for the 3D Munnar waterfall. */
export const createWaterfallFlowTexture = (): THREE.CanvasTexture => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('[KeralaThreeGeometry] 2D context unavailable for waterfall texture');

    // Horizontal edge taper + soft silky core streaks
    const sideFade = ctx.createLinearGradient(0, 0, 128, 0);
    sideFade.addColorStop(0, 'rgba(255,255,255,0)');
    sideFade.addColorStop(0.24, 'rgba(230,255,250,0.45)');
    sideFade.addColorStop(0.5, 'rgba(255,255,255,0.85)');
    sideFade.addColorStop(0.76, 'rgba(230,255,250,0.45)');
    sideFade.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sideFade;
    ctx.fillRect(0, 0, 128, 512);

    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 36; i += 1) {
        const sx = 18 + ((i * 37) % 92);
        const sy = (i * 89) % 512;
        const len = 60 + (i % 5) * 28;
        const sg = ctx.createLinearGradient(sx, sy, sx, sy + len);
        sg.addColorStop(0, 'rgba(255,255,255,0)');
        sg.addColorStop(0.5, 'rgba(255,255,255,0.48)');
        sg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = sg;
        ctx.fillRect(sx - 2, sy, 4, len);
        if (sy + len > 512) {
            ctx.fillRect(sx - 2, sy - 512, 4, len);
        }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
};

/** Creates a soft feathered elliptical mist cloud texture for volumetric light fog layers. */
export const createLightFogTexture = (): THREE.CanvasTexture => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 192;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('[KeralaThreeGeometry] 2D context unavailable for fog texture');
    ctx.save();
    ctx.translate(256, 96);
    ctx.scale(1, 192 / 512);
    const r = 248;
    const grad = ctx.createRadialGradient(0, 0, 12, 0, 0, r);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
    grad.addColorStop(0.42, 'rgba(220, 253, 242, 0.42)');
    grad.addColorStop(0.75, 'rgba(196, 181, 253, 0.16)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
};

/** Creates a volumetric diagonal crepuscular god-ray beam texture slicing through valley fog. */
export const createVolumetricRayTexture = (): THREE.CanvasTexture => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('[KeralaThreeGeometry] 2D context unavailable for god-ray texture');

    const gradX = ctx.createLinearGradient(0, 0, 256, 0);
    gradX.addColorStop(0, 'rgba(255,255,255,0)');
    gradX.addColorStop(0.32, 'rgba(236,253,245,0.28)');
    gradX.addColorStop(0.5, 'rgba(254,249,195,0.68)');
    gradX.addColorStop(0.68, 'rgba(196,181,253,0.28)');
    gradX.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradX;
    ctx.fillRect(0, 0, 256, 512);

    ctx.globalCompositeOperation = 'destination-in';
    const gradY = ctx.createLinearGradient(0, 0, 0, 512);
    gradY.addColorStop(0, 'rgba(255,255,255,0.1)');
    gradY.addColorStop(0.25, 'rgba(255,255,255,0.95)');
    gradY.addColorStop(0.8, 'rgba(255,255,255,0.45)');
    gradY.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradY;
    ctx.fillRect(0, 0, 256, 512);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
};

/** Creates a warm bioluminescent core + soft halo sprite texture for 3D fireflies. */
export const createFireflyGlowTexture = (): THREE.CanvasTexture => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('[KeralaThreeGeometry] 2D context unavailable for firefly texture');
    const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.18, 'rgba(254, 249, 195, 0.94)');
    grad.addColorStop(0.46, 'rgba(190, 242, 100, 0.4)');
    grad.addColorStop(1, 'rgba(52, 211, 153, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
};

/** Creates a razor-sharp Verci-inspired 4-point + 8-point optical Line Star flare texture. */
export const createLineStarTexture = (): THREE.CanvasTexture => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('[KeralaThreeGeometry] 2D context unavailable for line-star texture');

    ctx.save();
    ctx.translate(128, 128);

    // Central luminous bloom orb
    const core = ctx.createRadialGradient(0, 0, 0, 0, 0, 68);
    core.addColorStop(0, 'rgba(255, 255, 255, 1)');
    core.addColorStop(0.16, 'rgba(254, 240, 138, 0.85)');
    core.addColorStop(0.42, 'rgba(167, 139, 250, 0.35)');
    core.addColorStop(1, 'rgba(52, 211, 153, 0)');
    ctx.fillStyle = core;
    ctx.fillRect(-128, -128, 256, 256);

    // Primary razor-sharp orthogonal 4-point star needles
    const drawNeedle = (angle: number, len: number, width: number, alpha: number) => {
        ctx.save();
        ctx.rotate(angle);
        const g = ctx.createLinearGradient(-len, 0, len, 0);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(0.46, `rgba(255,255,255,${alpha})`);
        g.addColorStop(0.5, 'rgba(255,255,255,1)');
        g.addColorStop(0.54, `rgba(255,255,255,${alpha})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(-len, 0);
        ctx.quadraticCurveTo(0, -width, len, 0);
        ctx.quadraticCurveTo(0, width, -len, 0);
        ctx.fill();
        ctx.restore();
    };

    drawNeedle(0, 124, 3.6, 0.85);
    drawNeedle(Math.PI * 0.5, 124, 3.6, 0.85);
    drawNeedle(Math.PI * 0.25, 62, 2.0, 0.5);
    drawNeedle(-Math.PI * 0.25, 62, 2.0, 0.5);

    ctx.restore();
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
};

/** Builds a 3D wireframe Verci-style 4-point + diagonal vector starburst geometry for LineSegments. */
export const createWireStarGeometry = (radius = 1): THREE.BufferGeometry => {
    const r = radius;
    const d = radius * 0.42;
    const pts = [
        -r, 0, 0, r, 0, 0,
        0, -r, 0, 0, r, 0,
        0, 0, -r * 0.65, 0, 0, r * 0.65,
        -d, -d, 0, d, d, 0,
        -d, d, 0, d, -d, 0,
    ];
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return geom;
};
