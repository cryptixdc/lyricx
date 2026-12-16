import * as THREE from 'three';
import { createBackwaterSkyMaterial, createBackwaterWaterMaterial } from './shaders/waterShader';

export { createBackwaterSkyMaterial, createBackwaterWaterMaterial };

// src/components/visualizer/alleppey/alleppeyGeometry.ts
// Authentic Kerala backwater 3D geometry builders: detailed Kettuvallam houseboats, slender vallam canoes,
// traditional tiled-roof riverside homes, pinnate coconut palms, banana plants, mangroves, banks & lanterns.

const pushTri = (
    pos: number[],
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
) => {
    pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
};

const pushQuad = (
    pos: number[],
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
) => {
    pushTri(pos, ...p0, ...p1, ...p2);
    pushTri(pos, ...p0, ...p2, ...p3);
};

/** Evaluates natural winding S-curve channel bank X offset along depth Z. */
export const evaluateChannelCenterX = (z: number): number => Math.sin(z * 0.075) * 2.1;

/** Evaluates channel half-width expanding slightly in foreground and narrowing gently into misty distance. */
export const evaluateChannelHalfWidth = (z: number): number => {
    const dist = Math.max(0, Math.min(1, (-z + 8) / 56));
    return 12.2 - dist * 3.6;
};

/** Builds a compact merged Kettuvallam silhouette BufferGeometry (retained for geometry contracts and distant boats). */
export const buildKettuvallamGeometry = (): THREE.BufferGeometry => {
    const pos: number[] = [];

    const segs = 14;
    for (let i = 0; i < segs; i += 1) {
        const u0 = i / segs;
        const u1 = (i + 1) / segs;
        const x0 = (u0 - 0.5) * 9.6;
        const x1 = (u1 - 0.5) * 9.6;
        const prowLift0 = Math.pow(Math.abs(u0 - 0.5) * 2, 2.4) * 1.15;
        const prowLift1 = Math.pow(Math.abs(u1 - 0.5) * 2, 2.4) * 1.15;
        const w0 = Math.max(0.08, Math.sin(u0 * Math.PI) * 0.95);
        const w1 = Math.max(0.08, Math.sin(u1 * Math.PI) * 0.95);

        pushQuad(
            pos,
            [x0, -0.25 + prowLift0 * 0.55, w0 * 0.5],
            [x1, -0.25 + prowLift1 * 0.55, w1 * 0.5],
            [x1, 0.42 + prowLift1, w1],
            [x0, 0.42 + prowLift0, w0],
        );
        pushQuad(
            pos,
            [x0, 0.42 + prowLift0, -w0],
            [x1, 0.42 + prowLift1, -w1],
            [x1, -0.25 + prowLift1 * 0.55, -w1 * 0.5],
            [x0, -0.25 + prowLift0 * 0.55, -w0 * 0.5],
        );
    }

    const roofSegsX = 10;
    const roofSegsArc = 8;
    for (let ix = 0; ix < roofSegsX; ix += 1) {
        const u0 = ix / roofSegsX;
        const u1 = (ix + 1) / roofSegsX;
        const rx0 = -2.8 + u0 * 5.2;
        const rx1 = -2.8 + u1 * 5.2;
        const archH0 = 1.15 + Math.sin(u0 * Math.PI) * 0.42;
        const archH1 = 1.15 + Math.sin(u1 * Math.PI) * 0.42;

        for (let ia = 0; ia < roofSegsArc; ia += 1) {
            const a0 = -Math.PI * 0.5 + (ia / roofSegsArc) * Math.PI;
            const a1 = -Math.PI * 0.5 + ((ia + 1) / roofSegsArc) * Math.PI;
            pushQuad(
                pos,
                [rx0, 0.45 + Math.cos(a0) * archH0, Math.sin(a0) * 1.05],
                [rx0, 0.45 + Math.cos(a1) * archH0, Math.sin(a1) * 1.05],
                [rx1, 0.45 + Math.cos(a1) * archH1, Math.sin(a1) * 1.05],
                [rx1, 0.45 + Math.cos(a0) * archH1, Math.sin(a0) * 1.05],
            );
        }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geom.computeVertexNormals();
    return geom;
};

export interface DetailedKettuvallamMaterials {
    hull: THREE.Material;
    thatch: THREE.Material;
    woodTrim: THREE.Material;
    cabinGlow: THREE.Material;
    lampCore: THREE.Material;
}

/** Builds a detailed multi-part Kerala Kettuvallam houseboat (curved wooden hull, woven bamboo arch cabin, veranda seating, warm cabin lamps). */
export const buildDetailedKettuvallamGroup = (mats: DetailedKettuvallamMaterials): THREE.Group => {
    const group = new THREE.Group();
    const hullPos: number[] = [];
    const thatchPos: number[] = [];

    // 1. Long curved Anjili-wood hull with upturned prow & stern stemposts
    const segs = 18;
    for (let i = 0; i < segs; i += 1) {
        const u0 = i / segs;
        const u1 = (i + 1) / segs;
        const x0 = (u0 - 0.5) * 10.6;
        const x1 = (u1 - 0.5) * 10.6;
        const prowLift0 = Math.pow(Math.abs(u0 - 0.5) * 2, 2.55) * 1.32;
        const prowLift1 = Math.pow(Math.abs(u1 - 0.5) * 2, 2.55) * 1.32;
        const w0 = Math.max(0.06, Math.pow(Math.sin(u0 * Math.PI), 0.72) * 1.12);
        const w1 = Math.max(0.06, Math.pow(Math.sin(u1 * Math.PI), 0.72) * 1.12);

        // Starboard & port hull planks + flat deck
        pushQuad(
            hullPos,
            [x0, -0.26 + prowLift0 * 0.5, w0 * 0.55],
            [x1, -0.26 + prowLift1 * 0.5, w1 * 0.55],
            [x1, 0.44 + prowLift1, w1],
            [x0, 0.44 + prowLift0, w0],
        );
        pushQuad(
            hullPos,
            [x0, 0.44 + prowLift0, -w0],
            [x1, 0.44 + prowLift1, -w1],
            [x1, -0.26 + prowLift1 * 0.5, -w1 * 0.55],
            [x0, -0.26 + prowLift0 * 0.5, -w0 * 0.55],
        );
        pushQuad(
            hullPos,
            [x0, 0.42 + prowLift0, -w0 * 0.96],
            [x1, 0.42 + prowLift1, -w1 * 0.96],
            [x1, 0.42 + prowLift1, w1 * 0.96],
            [x0, 0.42 + prowLift0, w0 * 0.96],
        );
    }

    // 2. Woven arched coir/bamboo canopy segments (main saloon bay + upper helm canopy)
    const addArchRoof = (startX: number, endX: number, baseH: number, peakBoost: number, halfW: number) => {
        const segX = 12;
        const segA = 10;
        for (let ix = 0; ix < segX; ix += 1) {
            const u0 = ix / segX;
            const u1 = (ix + 1) / segX;
            const rx0 = startX + u0 * (endX - startX);
            const rx1 = startX + u1 * (endX - startX);
            const archH0 = baseH + Math.sin(u0 * Math.PI) * peakBoost;
            const archH1 = baseH + Math.sin(u1 * Math.PI) * peakBoost;
            for (let ia = 0; ia < segA; ia += 1) {
                const a0 = -Math.PI * 0.52 + (ia / segA) * (Math.PI * 1.04);
                const a1 = -Math.PI * 0.52 + ((ia + 1) / segA) * (Math.PI * 1.04);
                const y00 = 0.48 + Math.cos(a0) * archH0;
                const z00 = Math.sin(a0) * halfW;
                const y01 = 0.48 + Math.cos(a1) * archH0;
                const z01 = Math.sin(a1) * halfW;
                const y10 = 0.48 + Math.cos(a0) * archH1;
                const z10 = Math.sin(a0) * halfW;
                const y11 = 0.48 + Math.cos(a1) * archH1;
                const z11 = Math.sin(a1) * halfW;
                pushQuad(thatchPos, [rx0, y00, z00], [rx0, y01, z01], [rx1, y11, z11], [rx1, y10, z10]);
            }
        }
    };

    // Main arched woven cabin canopy + slightly lower bow veranda canopy
    addArchRoof(-3.2, 1.8, 1.24, 0.36, 1.18);
    addArchRoof(1.75, 3.15, 0.98, 0.16, 1.02);

    const hullGeom = new THREE.BufferGeometry();
    hullGeom.setAttribute('position', new THREE.Float32BufferAttribute(hullPos, 3));
    hullGeom.computeVertexNormals();
    const hullMesh = new THREE.Mesh(hullGeom, mats.hull);

    const thatchGeom = new THREE.BufferGeometry();
    thatchGeom.setAttribute('position', new THREE.Float32BufferAttribute(thatchPos, 3));
    thatchGeom.computeVertexNormals();
    const thatchMesh = new THREE.Mesh(thatchGeom, mats.thatch);
    group.add(hullMesh, thatchMesh);

    // 3. Carved wooden trim: gunwale struts, bow railing posts, interior seating benches & cabin bulkhead
    const trimGroup = new THREE.Group();
    const pillarGeo = new THREE.BoxGeometry(0.08, 0.92, 0.08);
    const railGeo = new THREE.BoxGeometry(1.75, 0.06, 0.06);
    for (const zSide of [-0.94, 0.94]) {
        for (const xPos of [-2.9, -1.7, -0.5, 0.7, 1.8, 2.95]) {
            const pillar = new THREE.Mesh(pillarGeo, mats.woodTrim);
            pillar.position.set(xPos, 0.92, zSide);
            trimGroup.add(pillar);
        }
        const bowRail = new THREE.Mesh(railGeo, mats.woodTrim);
        bowRail.position.set(3.4, 0.88, zSide * 0.72);
        bowRail.rotation.y = zSide > 0 ? -0.18 : 0.18;
        trimGroup.add(bowRail);
    }
    // Passenger viewing chairs on open front sundeck
    const chairGeo = new THREE.BoxGeometry(0.32, 0.28, 0.34);
    for (const zSeat of [-0.42, 0.42]) {
        const seat = new THREE.Mesh(chairGeo, mats.woodTrim);
        seat.position.set(2.45, 0.62, zSeat);
        trimGroup.add(seat);
    }
    // Timber coir-lashed bamboo ribs crowning the thatched vault
    const ribGeo = new THREE.TorusGeometry(1.18, 0.032, 5, 14, Math.PI);
    for (const rx of [-2.8, -1.8, -0.75, 0.35, 1.45]) {
        const rib = new THREE.Mesh(ribGeo, mats.woodTrim);
        rib.position.set(rx, 0.56, 0);
        rib.rotation.y = Math.PI * 0.5;
        trimGroup.add(rib);
    }
    group.add(trimGroup);

    // 4. Warm lit cabin saloon windows & hanging brass oil lamp on the prow
    const winGeo = new THREE.BoxGeometry(0.62, 0.34, 0.05);
    for (const zSide of [-0.98, 0.98]) {
        for (const wx of [-2.15, -1.05, 0.05, 1.1]) {
            const win = new THREE.Mesh(winGeo, mats.cabinGlow);
            win.position.set(wx, 0.88, zSide);
            group.add(win);
        }
    }
    // Front saloon doorway opening glow + hanging bow lantern
    const doorGlow = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 0.66), mats.cabinGlow);
    doorGlow.position.set(1.82, 0.92, 0);
    group.add(doorGlow);

    const bowLantern = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), mats.lampCore);
    bowLantern.position.set(4.55, 1.38, 0);
    bowLantern.name = 'houseboat-bow-lamp';
    group.add(bowLantern);

    const sternLantern = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), mats.lampCore);
    sternLantern.position.set(-4.35, 1.25, 0);
    group.add(sternLantern);

    return group;
};

/** Builds a slender traditional Kerala Vallam (wooden country canoe) silhouette + warm small oil lamp. */
export const buildVallamCanoeGroup = (woodMat: THREE.Material, lampMat: THREE.Material): THREE.Group => {
    const group = new THREE.Group();
    const pos: number[] = [];
    const segs = 12;
    for (let i = 0; i < segs; i += 1) {
        const u0 = i / segs;
        const u1 = (i + 1) / segs;
        const x0 = (u0 - 0.5) * 4.8;
        const x1 = (u1 - 0.5) * 4.8;
        const lift0 = Math.pow(Math.abs(u0 - 0.5) * 2, 2.2) * 0.45;
        const lift1 = Math.pow(Math.abs(u1 - 0.5) * 2, 2.2) * 0.45;
        const w0 = Math.max(0.03, Math.sin(u0 * Math.PI) * 0.32);
        const w1 = Math.max(0.03, Math.sin(u1 * Math.PI) * 0.32);
        pushQuad(pos, [x0, -0.08 + lift0 * 0.6, w0 * 0.45], [x1, -0.08 + lift1 * 0.6, w1 * 0.45], [x1, 0.16 + lift1, w1], [x0, 0.16 + lift0, w0]);
        pushQuad(pos, [x0, 0.16 + lift0, -w0], [x1, 0.16 + lift1, -w1], [x1, -0.08 + lift1 * 0.6, -w1 * 0.45], [x0, -0.08 + lift0 * 0.6, -w0 * 0.45]);
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geom.computeVertexNormals();
    group.add(new THREE.Mesh(geom, woodMat));

    const bowLamp = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), lampMat);
    bowLamp.position.set(1.9, 0.38, 0);
    group.add(bowLamp);
    return group;
};

/** Builds a traditional Kerala riverside home (laterite plinth, cream stucco walls, teak veranda pillars, sloping tiled hip roof). */
export const buildKeralaHouseGroup = (mats: {
    wall: THREE.Material;
    roof: THREE.Material;
    wood: THREE.Material;
    windowGlow: THREE.Material;
}): THREE.Group => {
    const group = new THREE.Group();

    // Raised veranda foundation + main cream wall cottage volume
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.35, 3.1), mats.wood);
    plinth.position.set(0, 0.175, 0);
    const walls = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.45, 2.35), mats.wall);
    walls.position.set(0, 1.02, -0.2);

    // Traditional four-sided sloping Kerala tiled roof with gentle eaves overhang
    const roofBase = new THREE.Mesh(new THREE.ConeGeometry(2.85, 1.35, 4), mats.roof);
    roofBase.position.set(0, 2.32, 0.02);
    roofBase.rotation.y = Math.PI * 0.25;
    roofBase.scale.set(1.06, 1.0, 0.92);

    // Lower front veranda lean-to awning
    const verandaRoof = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.12, 1.05), mats.roof);
    verandaRoof.position.set(0, 1.56, 1.08);
    verandaRoof.rotation.x = 0.28;

    // Dark carved teak veranda columns
    const colGeo = new THREE.BoxGeometry(0.11, 1.18, 0.11);
    for (const cx of [-1.42, -0.48, 0.48, 1.42]) {
        const col = new THREE.Mesh(colGeo, mats.wood);
        col.position.set(cx, 0.92, 1.32);
        group.add(col);
    }

    // Warm lit doorway & wooden shuttered side windows
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.92, 0.06), mats.windowGlow);
    door.position.set(0, 0.84, 0.99);
    const winL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.06), mats.windowGlow);
    winL.position.set(-0.92, 1.08, 0.99);
    const winR = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.06), mats.windowGlow);
    winR.position.set(0.92, 1.08, 0.99);

    group.add(plinth, walls, roofBase, verandaRoof, door, winL, winR);
    return group;
};

/** Builds curved Kerala coconut palm trunks and detailed pinnate frond canopies swaying in gentle breeze. */
export const buildCoconutPalmGroup = (
    material: THREE.Material,
    leanSign: number,
    height: number,
    seedPhase = 0,
): THREE.Group => {
    const grp = new THREE.Group();

    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 9; i += 1) {
        const t = i / 9;
        pts.push(new THREE.Vector3(
            leanSign * Math.pow(t, 1.38) * (height * 0.25),
            t * height,
            Math.sin(t * 2.1 + seedPhase) * 0.34,
        ));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const trunkGeom = new THREE.TubeGeometry(curve, 14, 0.21, 7, false);
    const trunkMesh = new THREE.Mesh(trunkGeom, material);
    grp.add(trunkMesh);

    const crown = new THREE.Group();
    const tip = pts[pts.length - 1];
    crown.position.copy(tip);
    grp.add(crown);
    grp.userData.crown = crown;

    // Arching pinnate coconut fronds with branching side leaflets for natural silhouettes
    const FROND_COUNT = 10;
    const frondPos: number[] = [];
    for (let f = 0; f < FROND_COUNT; f += 1) {
        const ang = (f / FROND_COUNT) * Math.PI * 2 + seedPhase * 0.3;
        const len = 3.1 + (f % 3) * 0.55;
        const pitch = 0.28 + (f % 3) * 0.22;
        const segs = 8;
        const cA = Math.cos(ang);
        const sA = Math.sin(ang);

        for (let s = 0; s < segs; s += 1) {
            const t0 = s / segs;
            const t1 = (s + 1) / segs;
            const r0 = t0 * len;
            const r1 = t1 * len;
            const y0 = Math.sin(t0 * Math.PI * 0.72 + pitch) * 1.15 - t0 * t0 * 1.95;
            const y1 = Math.sin(t1 * Math.PI * 0.72 + pitch) * 1.15 - t1 * t1 * 1.95;

            // Smooth tapered leaf blade strip forming natural curving coconut palm silhouette
            const bladeW0 = (0.14 + Math.sin(t0 * Math.PI) * 0.42) * (1 - t0 * 0.35);
            const bladeW1 = (0.14 + Math.sin(t1 * Math.PI) * 0.42) * (1 - t1 * 0.35);
            const droop0 = Math.sin(t0 * Math.PI) * 0.24;
            const droop1 = Math.sin(t1 * Math.PI) * 0.24;
            const px0 = -sA * bladeW0;
            const pz0 = cA * bladeW0;
            const px1 = -sA * bladeW1;
            const pz1 = cA * bladeW1;
            pushQuad(
                frondPos,
                [cA * r0 - px0, y0 - droop0, sA * r0 - pz0],
                [cA * r0 + px0, y0 - droop0, sA * r0 + pz0],
                [cA * r1 + px1, y1 - droop1, sA * r1 + pz1],
                [cA * r1 - px1, y1 - droop1, sA * r1 - pz1],
            );
        }
    }
    const frondGeom = new THREE.BufferGeometry();
    frondGeom.setAttribute('position', new THREE.Float32BufferAttribute(frondPos, 3));
    frondGeom.computeVertexNormals();
    crown.add(new THREE.Mesh(frondGeom, material));

    return grp;
};

/** Builds broad arching tropical banana plant (Vazha) leaf geometry for instanced shoreline clumps. */
export const buildBananaPlantGeometry = (): THREE.BufferGeometry => {
    const pos: number[] = [];
    const leafCount = 7;
    for (let i = 0; i < leafCount; i += 1) {
        const ang = (i / leafCount) * Math.PI * 2 + 0.25;
        const cA = Math.cos(ang);
        const sA = Math.sin(ang);
        const px = -sA;
        const pz = cA;
        const len = 1.45 + (i % 2) * 0.35;
        const segs = 5;
        for (let s = 0; s < segs; s += 1) {
            const t0 = s / segs;
            const t1 = (s + 1) / segs;
            const r0 = 0.12 + t0 * len;
            const r1 = 0.12 + t1 * len;
            const y0 = 0.6 + Math.sin(t0 * Math.PI * 0.75) * 1.15 - t0 * t0 * 0.55;
            const y1 = 0.6 + Math.sin(t1 * Math.PI * 0.75) * 1.15 - t1 * t1 * 0.55;
            const w0 = Math.sin(t0 * Math.PI) * 0.38 + 0.04;
            const w1 = Math.sin(t1 * Math.PI) * 0.38 + 0.02;
            pushQuad(
                pos,
                [cA * r0 - px * w0, y0, sA * r0 - pz * w0],
                [cA * r0 + px * w0, y0, sA * r0 + pz * w0],
                [cA * r1 + px * w1, y1, sA * r1 + pz * w1],
                [cA * r1 - px * w1, y1, sA * r1 - pz * w1],
            );
        }
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geom.computeVertexNormals();
    return geom;
};

/** Builds a layered mangrove / tropical shrub mound for instanced riverbank thickets. */
export const buildMangroveBushGeometry = (): THREE.BufferGeometry => {
    const geom = new THREE.IcosahedronGeometry(1.0, 1);
    const posAttr = geom.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i += 1) {
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        const vz = posAttr.getZ(i);
        const lump = 0.85 + 0.25 * Math.sin(vx * 3.1 + vz * 2.7);
        posAttr.setXYZ(i, vx * 1.35 * lump, Math.max(-0.2, vy * 0.78 + 0.35), vz * 1.2 * lump);
    }
    geom.computeVertexNormals();
    return geom;
};

/** Builds tall shoreline grass and reed tuft geometry for instanced water-edge detail. */
export const buildShoreReedGeometry = (): THREE.BufferGeometry => {
    const pos: number[] = [];
    const blades = 9;
    for (let i = 0; i < blades; i += 1) {
        const a = (i / blades) * Math.PI * 2;
        const bx = Math.cos(a) * 0.22;
        const bz = Math.sin(a) * 0.22;
        const leanX = Math.cos(a) * 0.38;
        const leanZ = Math.sin(a) * 0.38;
        const h = 0.85 + (i % 3) * 0.32;
        pushTri(
            pos,
            bx - Math.sin(a) * 0.06, 0, bz + Math.cos(a) * 0.06,
            bx + Math.sin(a) * 0.06, 0, bz - Math.cos(a) * 0.06,
            bx + leanX, h, bz + leanZ,
        );
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geom.computeVertexNormals();
    return geom;
};

/** Builds an S-curving left or right vegetated riverbank strip sloping gently beneath the waterline. */
export const buildShoreBankGeometry = (side: -1 | 1, waterY: number): THREE.BufferGeometry => {
    const zSteps = 44;
    const xSteps = 5;
    const pos: number[] = [];
    const uvs: number[] = [];

    const zStart = 18;
    const zEnd = -66;
    const grid = (iz: number, ix: number): [number, number, number] => {
        const vz = iz / zSteps;
        const z = zStart + vz * (zEnd - zStart);
        const centerX = evaluateChannelCenterX(z);
        const halfW = evaluateChannelHalfWidth(z);
        const shoreEdgeX = centerX + side * halfW;
        const vx = ix / xSteps;
        const x = shoreEdgeX + side * (vx * 26 - 1.2);
        const hillLift = vx === 0 ? -0.35 : (Math.pow(vx, 0.72) * 1.45 + Math.sin(z * 0.22 + vx * 3) * 0.24);
        return [x, waterY + hillLift, z];
    };

    for (let iz = 0; iz < zSteps; iz += 1) {
        for (let ix = 0; ix < xSteps; ix += 1) {
            const p00 = grid(iz, ix);
            const p01 = grid(iz, ix + 1);
            const p10 = grid(iz + 1, ix);
            const p11 = grid(iz + 1, ix + 1);
            if (side === 1) {
                pushQuad(pos, p00, p10, p11, p01);
            } else {
                pushQuad(pos, p00, p01, p11, p10);
            }
            uvs.push(0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0);
        }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.computeVertexNormals();
    return geom;
};

/** Builds a small floating brass oil-lantern lotus bowl for water illumination. */
export const buildLanternBowlGeometry = (): THREE.BufferGeometry => (
    new THREE.CylinderGeometry(0.42, 0.22, 0.24, 8, 1)
);
