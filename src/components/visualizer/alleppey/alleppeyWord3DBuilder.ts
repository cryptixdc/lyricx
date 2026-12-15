import * as THREE from 'three';
import type { Theme } from '../../../types';
import { resolveThemeFontStack, resolveThemeFontWeight } from '../../../utils/fontStacks';
import { splitLyricGraphemes } from '../../../utils/lyrics/graphemeTiming';
import type { KeralaPreparedLine } from '../kerala/keralaSceneModel';
import { stepSpring, type SpringValue } from '../kerala/keralaPhysics';
import type { AlleppeyResolvedColors } from './alleppeyPalette';
import { BACKWATER_SURFACE_Y } from './alleppeyPhysics';

// src/components/visualizer/alleppey/alleppeyWord3DBuilder.ts
// Luminous lantern-gliding 3D words drifting over the Alleppey lagoon with dual extruded brass bevels
// and golden droplet shockwave rings triggered on each sung word onset.

export interface AlleppeyWordNode {
    index: number;
    token: KeralaPreparedLine['tokens'][number];
    text: string;
    group: THREE.Group;
    frontMesh: THREE.Mesh;
    bevelMesh: THREE.Mesh;
    bevelMat: THREE.MeshBasicMaterial;
    dropRingMesh: THREE.Mesh;
    dropRingMat: THREE.MeshBasicMaterial;
    dropStreakMesh: THREE.Mesh;
    dropStreakMat: THREE.MeshBasicMaterial;
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    texture: THREE.CanvasTexture;
    baseX: number;
    baseY: number;
    baseZ: number;
    scaleSp: SpringValue;
    glideXSp: SpringValue;
    bobYSp: SpringValue;
    zSp: SpringValue;
    tiltXSp: SpringValue;
    tiltYSp: SpringValue;
    lastPaintKey: string;
    shockSpawned: boolean;
}

export interface AlleppeyLanternRig {
    root: THREE.Group;
    words: AlleppeyWordNode[];
    guideLine: THREE.Line;
    guideLineMat: THREE.LineBasicMaterial;
    activeBeamMat: THREE.LineBasicMaterial;
    activeBeamLine: THREE.Line;
    curvePoints: THREE.Vector3[];
    wordFracs: number[];
    dispose: () => void;
}

const WORLD_PER_PX = 0.0112;
const clamp01 = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 1 : v);

const paintLanternWordTexture = (
    node: AlleppeyWordNode,
    fontFamily: string,
    weight: number,
    fontPx: number,
    state: 'future' | 'active' | 'past',
    prog: number,
    pulse: number,
    bloomNorm: number,
    colors: AlleppeyResolvedColors,
) => {
    const qProg = state === 'active' ? Math.round(prog * 22) : state;
    const key = `${state}|${qProg}|${Math.round(pulse * 8)}|${Math.round(bloomNorm * 8)}|${colors.litGlow}|${colors.accentCss}`;
    if (key === node.lastPaintKey) return;
    node.lastPaintKey = key;

    const { ctx, canvas, text } = node;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.font = `${weight} ${fontPx}px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const cx = w * 0.5;
    const cy = h * 0.48;
    const textW = Math.max(40, ctx.measureText(text).width);

    if (state === 'future') {
        ctx.strokeStyle = 'rgba(253, 230, 138, 0.22)';
        ctx.lineWidth = Math.max(2, fontPx * 0.045);
        ctx.strokeText(text, cx, cy);
        ctx.fillStyle = colors.unlitInk;
        ctx.fillText(text, cx, cy);
        node.texture.needsUpdate = true;
        return;
    }

    const isActive = state === 'active';

    // Warm translucent brass oil-lantern glow capsule behind active sung word
    if (isActive) {
        const padX = fontPx * 0.42;
        const padY = fontPx * 0.34;
        const pillW = textW + padX * 2;
        const pillH = fontPx * 1.12 + padY * 0.4;
        const bg = ctx.createRadialGradient(cx, cy, fontPx * 0.1, cx, cy, Math.max(pillW * 0.55, 60));
        bg.addColorStop(0, 'rgba(253, 230, 138, 0.28)');
        bg.addColorStop(0.55, 'rgba(16, 185, 129, 0.16)');
        bg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.save();
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.roundRect(cx - pillW * 0.5, cy - pillH * 0.5, pillW, pillH, 24);
        ctx.fill();
        ctx.strokeStyle = 'rgba(253, 230, 138, 0.52)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
    }

    // Crisp rim shadow + lantern optical halo
    ctx.save();
    ctx.strokeStyle = 'rgba(2, 16, 12, 0.9)';
    ctx.lineWidth = Math.max(5, fontPx * 0.14);
    ctx.strokeText(text, cx, cy + 2);
    ctx.strokeStyle = colors.litGlow;
    ctx.globalAlpha = isActive ? Math.min(0.95, 0.55 + bloomNorm * 0.25 + pulse * 0.2) : 0.32;
    ctx.lineWidth = Math.max(3, fontPx * (isActive ? 0.11 : 0.06));
    ctx.strokeText(text, cx, cy);
    ctx.restore();

    // Warm sunlit ivory-to-gold gradient fill + optical light sweep
    ctx.save();
    const grad = ctx.createLinearGradient(cx - textW * 0.5, cy - fontPx * 0.45, cx + textW * 0.5, cy + fontPx * 0.45);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.52, isActive ? colors.litCore : colors.frameCss);
    grad.addColorStop(1, isActive ? colors.accentCss : colors.litCore);
    ctx.fillStyle = grad;
    ctx.globalAlpha = isActive ? 1 : 0.9;
    ctx.fillText(text, cx, cy);

    if (isActive) {
        const sweepX = cx - textW * 0.72 + textW * 1.44 * prog;
        const beamW = Math.max(34, fontPx * 0.62);
        const sheen = ctx.createLinearGradient(sweepX - beamW, cy - fontPx * 0.4, sweepX + beamW, cy + fontPx * 0.4);
        sheen.addColorStop(0, 'rgba(255,255,255,0)');
        sheen.addColorStop(0.45, 'rgba(255,255,255,0.95)');
        sheen.addColorStop(0.58, 'rgba(254,240,138,0.9)');
        sheen.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = sheen;
        ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();

    if (isActive) {
        const barW = Math.max(16, textW * Math.max(0.16, prog));
        ctx.save();
        ctx.fillStyle = colors.accentCss;
        ctx.beginPath();
        ctx.roundRect(cx - textW * 0.5, cy + fontPx * 0.54, barW, Math.max(4, fontPx * 0.06), 4);
        ctx.fill();
        ctx.restore();
    }

    node.texture.needsUpdate = true;
};

/** Builds floating water-lantern word rigs positioned cleanly above the dark-emerald Alleppey water surface. */
export const createAlleppeyLanternRig = (params: {
    line: KeralaPreparedLine;
    theme: Theme;
    colors: AlleppeyResolvedColors;
    lyricsFontScale: number;
    isPreviewMode: boolean;
    aspect: number;
    measureCtx: CanvasRenderingContext2D;
}): AlleppeyLanternRig | null => {
    const { line, theme, colors, lyricsFontScale, isPreviewMode, aspect, measureCtx } = params;
    if (line.tokens.length === 0) return null;

    const themeStack = resolveThemeFontStack(theme);
    const fontFamily = `"Cormorant Garamond", "Plus Jakarta Sans", "Noto Serif Malayalam", "Manjari", ${themeStack}`;
    const weight = Math.max(700, resolveThemeFontWeight(theme, 800));
    const scaleFactor = Math.max(0.72, Math.min(1.5, lyricsFontScale));
    const baseFontPx = isPreviewMode ? 112 : Math.round(90 * scaleFactor);

    const aspectFit = aspect < 1 ? Math.max(0.52, aspect * 0.95) : Math.min(1.12, aspect * 0.58);
    const maxRowPx = Math.max(620, Math.round(1420 * aspectFit));
    const maxTokenPx = Math.max(420, Math.floor(1024 - baseFontPx * 1.25));

    type Piece = { tok: KeralaPreparedLine['tokens'][number]; text: string; pxW: number; rowX: number };
    const rows: Array<{ pieces: Piece[]; totalW: number }> = [];
    let fontPx = baseFontPx;

    for (let pass = 0; pass < 2; pass += 1) {
        measureCtx.font = `${weight} ${fontPx}px ${fontFamily}`;
        rows.length = 0;
        let curPieces: Piece[] = [];
        let curW = 0;
        const gap = Math.round(fontPx * 0.42);

        const pushPiece = (tok: KeralaPreparedLine['tokens'][number], text: string) => {
            const w = Math.max(24, Math.ceil(measureCtx.measureText(text).width));
            const needed = (curPieces.length > 0 ? gap : 0) + w;
            if (curPieces.length > 0 && curW + needed > maxRowPx) {
                rows.push({ pieces: curPieces, totalW: curW });
                curPieces = [{ tok, text, pxW: w, rowX: 0 }];
                curW = w;
            } else {
                const startX = curPieces.length > 0 ? curW + gap : 0;
                curPieces.push({ tok, text, pxW: w, rowX: startX });
                curW = startX + w;
            }
        };

        for (const tok of line.tokens) {
            const clean = tok.text.trim();
            if (!clean) continue;
            const fullW = measureCtx.measureText(clean).width;
            const limit = Math.min(maxRowPx, maxTokenPx);
            if (fullW > limit) {
                let chunk = '';
                for (const g of splitLyricGraphemes(clean)) {
                    const next = chunk + g;
                    if (chunk && measureCtx.measureText(next).width > limit) {
                        pushPiece(tok, chunk);
                        chunk = g;
                    } else {
                        chunk = next;
                    }
                }
                if (chunk) pushPiece(tok, chunk);
            } else {
                pushPiece(tok, clean);
            }
        }
        if (curPieces.length > 0) rows.push({ pieces: curPieces, totalW: curW });
        if (rows.length <= 2 || pass === 1) break;
        fontPx = Math.max(54, Math.floor(fontPx * (2.2 / rows.length)));
    }

    if (rows.length === 0) return null;

    const root = new THREE.Group();
    const words: AlleppeyWordNode[] = [];
    const disposableGeoms: THREE.BufferGeometry[] = [];
    const disposableMats: THREE.Material[] = [];
    const disposableTex: THREE.Texture[] = [];

    const rowHeight = fontPx * WORLD_PER_PX * 1.54;
    const totalH = (rows.length - 1) * rowHeight;
    const dropRingGeom = new THREE.RingGeometry(0.28, 0.39, 32);
    const dropStreakGeom = new THREE.PlaneGeometry(0.06, 1.0);
    disposableGeoms.push(dropRingGeom, dropStreakGeom);

    const anchors: THREE.Vector3[] = [];
    let gIdx = 0;

    for (let r = 0; r < rows.length; r += 1) {
        const row = rows[r];
        const rowCenter = row.totalW * 0.5;
        const rowY = 1.45 + totalH * 0.5 - r * rowHeight;

        for (const piece of row.pieces) {
            const cw = Math.min(1024, Math.max(256, Math.ceil((piece.pxW + fontPx * 1.25) / 8) * 8));
            const ch = Math.min(512, Math.max(192, Math.ceil((fontPx * 2.15) / 8) * 8));
            const canvas = document.createElement('canvas');
            canvas.width = cw;
            canvas.height = ch;
            const ctx = canvas.getContext('2d');
            if (!ctx) continue;

            const tex = new THREE.CanvasTexture(canvas);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = 4;
            disposableTex.push(tex);

            const planeGeom = new THREE.PlaneGeometry(cw * WORLD_PER_PX, ch * WORLD_PER_PX);
            disposableGeoms.push(planeGeom);

            const frontMat = new THREE.MeshBasicMaterial({
                map: tex,
                transparent: true,
                depthWrite: false,
                fog: false,
                side: THREE.DoubleSide,
            });
            const bevelMat = new THREE.MeshBasicMaterial({
                map: tex,
                color: colors.lanternHex,
                transparent: true,
                opacity: 0.42,
                depthWrite: false,
                fog: false,
                side: THREE.DoubleSide,
            });
            disposableMats.push(frontMat, bevelMat);

            const frontMesh = new THREE.Mesh(planeGeom, frontMat);
            frontMesh.renderOrder = 26;
            const bevelMesh = new THREE.Mesh(planeGeom, bevelMat);
            bevelMesh.position.set(0.05, -0.05, -0.15);
            bevelMesh.renderOrder = 25;

            const dropRingMat = new THREE.MeshBasicMaterial({
                color: colors.lanternHex,
                transparent: true,
                opacity: 0,
                blending: THREE.AdditiveBlending,
                depthTest: false,
                depthWrite: false,
                side: THREE.DoubleSide,
            });
            const dropRingMesh = new THREE.Mesh(dropRingGeom, dropRingMat);
            dropRingMesh.rotation.x = -Math.PI * 0.5;
            dropRingMesh.renderOrder = 18;

            const dropStreakMat = new THREE.MeshBasicMaterial({
                color: colors.lanternHex,
                transparent: true,
                opacity: 0,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
                side: THREE.DoubleSide,
            });
            const dropStreakMesh = new THREE.Mesh(dropStreakGeom, dropStreakMat);
            dropStreakMesh.renderOrder = 22;
            disposableMats.push(dropRingMat, dropStreakMat);

            const baseX = (piece.rowX + piece.pxW * 0.5 - rowCenter) * WORLD_PER_PX;
            const baseY = rowY + Math.sin(gIdx * 1.1) * 0.16;
            const baseZ = 1.6 + Math.cos(gIdx * 1.2) * 0.85;

            dropRingMesh.position.set(baseX, BACKWATER_SURFACE_Y + 0.08, baseZ);
            dropStreakMesh.position.set(baseX, (baseY + BACKWATER_SURFACE_Y) * 0.5, baseZ);

            const group = new THREE.Group();
            group.position.set(baseX, baseY, baseZ);
            group.add(bevelMesh, frontMesh);
            root.add(group, dropRingMesh, dropStreakMesh);
            anchors.push(new THREE.Vector3(baseX, baseY - fontPx * WORLD_PER_PX * 0.58, baseZ - 0.05));

            const node: AlleppeyWordNode = {
                index: gIdx,
                token: piece.tok,
                text: piece.text,
                group,
                frontMesh,
                bevelMesh,
                bevelMat,
                dropRingMesh,
                dropRingMat,
                dropStreakMesh,
                dropStreakMat,
                canvas,
                ctx,
                texture: tex,
                baseX,
                baseY,
                baseZ,
                scaleSp: { x: 0.78, v: 0 },
                glideXSp: { x: 1.8, v: 0 },
                bobYSp: { x: 0.3, v: 0 },
                zSp: { x: -3.2, v: 0 },
                tiltXSp: { x: 0.24, v: 0 },
                tiltYSp: { x: (gIdx % 2 === 0 ? -1 : 1) * 0.3, v: 0 },
                lastPaintKey: '',
                shockSpawned: false,
            };
            paintLanternWordTexture(node, fontFamily, weight, fontPx, 'future', 0, 0, 0.5, colors);
            words.push(node);
            gIdx += 1;
        }
    }

    if (words.length === 0 || anchors.length === 0) {
        for (const g of disposableGeoms) g.dispose();
        for (const m of disposableMats) m.dispose();
        for (const t of disposableTex) t.dispose();
        return null;
    }

    const curvePoints = anchors.length === 1
        ? new THREE.CatmullRomCurve3([
            new THREE.Vector3(anchors[0].x - 3.2, anchors[0].y, anchors[0].z),
            anchors[0].clone(),
            new THREE.Vector3(anchors[0].x + 3.2, anchors[0].y, anchors[0].z),
        ]).getPoints(110)
        : new THREE.CatmullRomCurve3(anchors, false, 'centripetal', 0.45).getPoints(110);

    const wordFracs = anchors.length === 1
        ? [0.5]
        : anchors.map((_, idx) => idx / Math.max(1, anchors.length - 1));

    const guideGeom = new THREE.BufferGeometry().setFromPoints(curvePoints);
    const activeGeom = new THREE.BufferGeometry().setFromPoints(curvePoints);
    activeGeom.setDrawRange(0, 0);
    disposableGeoms.push(guideGeom, activeGeom);

    const guideLineMat = new THREE.LineBasicMaterial({
        color: colors.mistHex,
        transparent: true,
        opacity: 0.24,
    });
    const activeBeamMat = new THREE.LineBasicMaterial({
        color: colors.lanternHex,
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
    });
    disposableMats.push(guideLineMat, activeBeamMat);

    const guideLine = new THREE.Line(guideGeom, guideLineMat);
    const activeBeamLine = new THREE.Line(activeGeom, activeBeamMat);
    guideLine.renderOrder = 23;
    activeBeamLine.renderOrder = 24;
    guideLine.frustumCulled = false;
    activeBeamLine.frustumCulled = false;
    root.add(guideLine, activeBeamLine);

    const painter = (n: AlleppeyWordNode, st: 'future' | 'active' | 'past', p: number, pul: number, bl: number) => {
        paintLanternWordTexture(n, fontFamily, weight, fontPx, st, p, pul, bl, colors);
    };

    const rig: AlleppeyLanternRig = {
        root,
        words,
        guideLine,
        guideLineMat,
        activeBeamMat,
        activeBeamLine,
        curvePoints,
        wordFracs,
        dispose: () => {
            for (const g of disposableGeoms) g.dispose();
            for (const m of disposableMats) m.dispose();
            for (const t of disposableTex) t.dispose();
        },
    };
    PAINTER_MAP.set(rig, painter);
    return rig;
};

type PainterFn = (n: AlleppeyWordNode, st: 'future' | 'active' | 'past', prog: number, pulse: number, bloom: number) => void;
const PAINTER_MAP = new WeakMap<AlleppeyLanternRig, PainterFn>();

/** Advances lantern-glide word springs and triggers golden droplet shockwaves onto the water surface. */
export const updateAlleppeyLanternRigFrame = (
    rig: AlleppeyLanternRig,
    params: {
        timeSec: number;
        dt: number;
        snapMotion: boolean;
        pulse: number;
        bass: number;
        textMotion: number;
        bloomNorm: number;
        colors: AlleppeyResolvedColors;
        onWordShockwave?: (x: number, z: number) => void;
    },
) => {
    const { timeSec, dt, snapMotion, pulse, bass, textMotion, bloomNorm, colors, onWordShockwave } = params;
    const painter = PAINTER_MAP.get(rig);
    let litFrac = 0;

    for (let i = 0; i < rig.words.length; i += 1) {
        const w = rig.words[i];
        const isAct = timeSec >= w.token.startTime && timeSec <= w.token.endTime;
        const isPast = timeSec > w.token.endTime;
        const span = Math.max(0.04, w.token.endTime - w.token.startTime);
        const prog = clamp01((timeSec - w.token.startTime) / span);

        if (isAct) {
            const nf = rig.wordFracs[Math.min(rig.words.length - 1, i + 1)];
            litFrac = rig.wordFracs[i] + (nf - rig.wordFracs[i]) * (prog * 0.7);
            if (!w.shockSpawned) {
                w.shockSpawned = true;
                onWordShockwave?.(w.baseX, w.baseZ);
            }
        } else if (isPast) {
            litFrac = Math.max(litFrac, rig.wordFracs[i]);
        } else {
            w.shockSpawned = false;
        }

        const state: 'future' | 'active' | 'past' = isAct ? 'active' : (isPast ? 'past' : 'future');
        painter?.(w, state, prog, pulse, bloomNorm);

        const targetScale = isAct ? (1.18 + pulse * 0.14) : (isPast ? 1.02 : 0.9);
        const targetGlideX = isAct ? (-0.25 + prog * 0.35) * textMotion : (isPast ? -0.18 * textMotion : 0.35 * textMotion);
        const targetBobY = isAct ? Math.sin(prog * Math.PI) * 0.28 * textMotion : 0;
        const targetZ = isAct ? (1.85 + bass * 0.85) * Math.max(0.2, textMotion) : (isPast ? 0.2 : -0.9);
        const targetTiltX = isAct ? (-0.09 * Math.sin(prog * Math.PI) * textMotion) : (isPast ? 0 : 0.08 * textMotion);
        const targetTiltY = isAct ? (Math.cos(prog * Math.PI) * 0.16 * (i % 2 === 0 ? 1 : -1) * textMotion) : 0;

        if (snapMotion) {
            w.scaleSp.x = targetScale; w.scaleSp.v = 0;
            w.glideXSp.x = targetGlideX; w.glideXSp.v = 0;
            w.bobYSp.x = targetBobY; w.bobYSp.v = 0;
            w.zSp.x = targetZ; w.zSp.v = 0;
            w.tiltXSp.x = targetTiltX; w.tiltXSp.v = 0;
            w.tiltYSp.x = targetTiltY; w.tiltYSp.v = 0;
        } else {
            stepSpring(w.scaleSp, targetScale, 220, 14, dt);
            stepSpring(w.glideXSp, targetGlideX, 150, 14, dt);
            stepSpring(w.bobYSp, targetBobY, 180, 14, dt);
            stepSpring(w.zSp, targetZ, 165, 13, dt);
            stepSpring(w.tiltXSp, targetTiltX, 150, 13, dt);
            stepSpring(w.tiltYSp, targetTiltY, 150, 13, dt);
        }

        const waterBuoyancy = snapMotion ? 0 : Math.sin(timeSec * 1.45 + i * 0.85) * 0.085 * textMotion;
        const curY = w.baseY + w.bobYSp.x + waterBuoyancy;
        const curX = w.baseX + w.glideXSp.x;
        const curZ = w.baseZ + w.zSp.x;

        w.group.position.set(curX, curY, curZ);
        w.group.rotation.set(w.tiltXSp.x, w.tiltYSp.x, waterBuoyancy * 0.35);
        w.group.scale.setScalar(Math.max(0.28, w.scaleSp.x));

        w.bevelMat.color.setHex(colors.lanternHex);
        w.bevelMat.opacity = isAct ? 0.56 : (isPast ? 0.3 : 0.14);

        // Golden droplet shockwave falling onto the water + expanding golden splash ring on active word
        if (isAct) {
            w.dropRingMesh.visible = true;
            w.dropRingMesh.position.set(curX, BACKWATER_SURFACE_Y + 0.09, curZ);
            w.dropRingMesh.scale.setScalar(0.8 + prog * 4.8);
            w.dropRingMat.color.setHex(colors.lanternHex);
            w.dropRingMat.opacity = (1 - prog) * 0.88;

            const dropFade = prog < 0.45 ? (1 - prog / 0.45) : 0;
            w.dropStreakMesh.visible = dropFade > 0.02;
            w.dropStreakMesh.position.set(curX, curY - (curY - BACKWATER_SURFACE_Y) * Math.min(1, prog * 2.2), curZ);
            w.dropStreakMesh.scale.set(1, 0.9 + bass * 0.8, 1);
            w.dropStreakMat.color.setHex(colors.lanternHex);
            w.dropStreakMat.opacity = dropFade * 0.85;
        } else {
            w.dropRingMesh.visible = false;
            w.dropStreakMesh.visible = false;
        }
    }

    const total = rig.curvePoints.length;
    const drawCount = Math.min(total, Math.max(0, Math.round(clamp01(litFrac) * total)));
    rig.activeBeamLine.geometry.setDrawRange(0, drawCount);
    rig.guideLineMat.color.setHex(colors.mistHex);
    rig.activeBeamMat.color.setHex(colors.lanternHex);
};
