import * as THREE from 'three';

// src/components/visualizer/kerala/keralaThreeGeometry.ts
// Procedural 3D geometries and canvas textures for Kerala Munnar: sculpted 5-petal Neelakurinji
// bell blossoms with vertex colors, terraced Western Ghats hill terrain, light-fog wisps, and firefly glows.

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
    const segX = 72;
    const segY = 14;
    const positions: number[] = [];
    const indices: number[] = [];

    for (let iy = 0; iy <= segY; iy += 1) {
        const v = iy / segY; // 0 = crest, 1 = valley floor
        for (let ix = 0; ix <= segX; ix += 1) {
            const u = ix / segX;
            const normX = u * 2 - 1;
            const x = normX * params.width * 0.5;
            const crestY = evaluateMunnarRidgeHeight(normX, params.baseY, params.ampY, params.freqA, params.freqB, params.phase);
            // Subtle stepped tea-terrace undulation along slope
            const terraceRipple = Math.sin(v * Math.PI * params.terraceRows * 2) * 0.16 * (1 - v);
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

    // Terraced tea-plantation contour lines along hillside face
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
 * Sculpts a genuine 3D 5-petal Neelakurinji (Strobilanthes kunthiana) bell flower head:
 * deep violet tubular throat flaring into 5 curved lavender petals + emerald calyx + golden stamens.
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

    const PETALS = 5;
    for (let p = 0; p < PETALS; p += 1) {
        const aMid = (p / PETALS) * Math.PI * 2;
        const aLeft = aMid - 0.52;
        const aRight = aMid + 0.52;

        // Inner deep-indigo bell throat flaring outward to lavender-periwinkle petal lobes
        const rInner = 0.06;
        const rMid = 0.42;
        const rTip = 0.78;

        const zBase = -0.22;
        const zMid = 0.16;
        const zTip = 0.34;

        const ix = Math.cos(aMid) * rInner;
        const iy = Math.sin(aMid) * rInner;

        const lx = Math.cos(aLeft) * rMid;
        const ly = Math.sin(aLeft) * rMid;
        const rx = Math.cos(aRight) * rMid;
        const ry = Math.sin(aRight) * rMid;

        const tx = Math.cos(aMid) * rTip;
        const ty = Math.sin(aMid) * rTip;

        // Lower bell flare (deep violet -> bright Neelakurinji violet)
        pushTri(
            0, 0, zBase, 0.28, 0.14, 0.62,
            lx, ly, zMid, 0.55, 0.42, 0.96,
            rx, ry, zMid, 0.55, 0.42, 0.96,
        );
        // Outer curved corolla lobe (bright violet -> luminous pearl-lavender rim)
        pushTri(
            lx, ly, zMid, 0.58, 0.46, 0.97,
            tx, ty, zTip, 0.85, 0.78, 1.0,
            rx, ry, zMid, 0.58, 0.46, 0.97,
        );
        // Subtle glowing throat vein highlight
        pushTri(
            ix, iy, zBase + 0.08, 0.96, 0.88, 0.56,
            tx * 0.68, ty * 0.68, zTip - 0.05, 0.78, 0.7, 0.99,
            lx * 0.62, ly * 0.62, zMid - 0.02, 0.52, 0.38, 0.92,
        );
        // Emerald green sepal cup behind petal base so rotating flowers look complete from any angle
        pushTri(
            0, 0, zBase - 0.16, 0.08, 0.45, 0.28,
            rx * 0.48, ry * 0.48, zBase + 0.02, 0.18, 0.68, 0.42,
            lx * 0.48, ly * 0.48, zBase + 0.02, 0.18, 0.68, 0.42,
        );
    }

    // Golden-cream stamen core jewel inside bell throat
    const stSides = 5;
    for (let s = 0; s < stSides; s += 1) {
        const a0 = (s / stSides) * Math.PI * 2 + 0.3;
        const a1 = ((s + 1) / stSides) * Math.PI * 2 + 0.3;
        pushTri(
            0, 0, 0.16, 1.0, 0.96, 0.72,
            Math.cos(a0) * 0.15, Math.sin(a0) * 0.15, 0.02, 0.98, 0.8, 0.35,
            Math.cos(a1) * 0.15, Math.sin(a1) * 0.15, 0.02, 0.98, 0.8, 0.35,
        );
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geom.computeVertexNormals();
    return geom;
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
    const grad = ctx.createRadialGradient(0, 0, 14, 0, 0, r);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
    grad.addColorStop(0.45, 'rgba(230, 252, 245, 0.32)');
    grad.addColorStop(0.78, 'rgba(196, 181, 253, 0.1)');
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

/** Creates a warm bioluminescent core + soft halo sprite texture for 3D fireflies. */
export const createFireflyGlowTexture = (): THREE.CanvasTexture => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('[KeralaThreeGeometry] 2D context unavailable for firefly texture');
    const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.18, 'rgba(254, 249, 195, 0.92)');
    grad.addColorStop(0.46, 'rgba(190, 242, 100, 0.36)');
    grad.addColorStop(1, 'rgba(52, 211, 153, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
};
