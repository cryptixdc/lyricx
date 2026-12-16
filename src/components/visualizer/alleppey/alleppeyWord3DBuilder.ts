import * as THREE from 'three';
import type { Theme } from '../../../types';
import { resolveThemeFontStack, resolveThemeFontWeight } from '../../../utils/fontStacks';
import type { KeralaPreparedLine } from '../kerala/keralaSceneModel';
import { stepSpring, type SpringValue } from '../kerala/keralaPhysics';
import { wrapWordByGraphemes } from './alleppeyLyricPrep';
import type { AlleppeyResolvedColors } from './alleppeyPalette';
import { BACKWATER_SURFACE_Y } from './alleppeyPhysics';

// src/components/visualizer/alleppey/alleppeyWord3DBuilder.ts
// Luminous horizon-framed 3D lyrics for Alappuzha Backwaters: word-by-word illumination,
// gentle entrance drift, subtle active word elevation, mist-like exit fades,
// recessed upcoming preview hint, and golden droplet water ripples on word onset.

export interface AlleppeyWordNode {
    index: number;
    token: KeralaPreparedLine['tokens'][number];
    text: string;
    group: THREE.Group;
    frontMesh: THREE.Mesh;
    frontMat: THREE.MeshBasicMaterial;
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
    opacitySp: SpringValue;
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
    upcomingPlane: THREE.Mesh;
    upcomingMat: THREE.MeshBasicMaterial;
    upcomingTex: THREE.CanvasTexture;
    curvePoints: THREE.Vector3[];
    wordFracs: number[];
    isCompletedState: boolean;
    spanWorldW: number;
    dispose: () => void;
}

const WORLD_PER_PX = 0.0108;
const clamp01 = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 1 : v);

const paintLanternWordTexture = (
    node: AlleppeyWordNode,
    fontFamily: string,
    weight: number,
    fontPx: number,
    state: 'future' | 'active' | 'past' | 'completedLine',
    prog: number,
    pulse: number,
    bloomNorm: number,
    colors: AlleppeyResolvedColors,
) => {
    const qProg = state === 'active' ? Math.round(prog * 22) : state;
    const key = `${state}|${qProg}|${Math.round(pulse * 8)}|${Math.round(bloomNorm * 8)}|${colors.preset}|${colors.litGlow}|${colors.accentCss}`;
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

    if (state === 'completedLine') {
        ctx.strokeStyle = colors.rimOutlineCss;
        ctx.lineWidth = Math.max(4, fontPx * 0.11);
        ctx.strokeText(text, cx, cy + 1);
        ctx.fillStyle = colors.completedInk;
        ctx.fillText(text, cx, cy);
        node.texture.needsUpdate = true;
        return;
    }

    if (state === 'future') {
        ctx.strokeStyle = colors.rimOutlineCss;
        ctx.lineWidth = Math.max(4, fontPx * 0.11);
        ctx.strokeText(text, cx, cy + 1);
        ctx.fillStyle = colors.unlitInk;
        ctx.fillText(text, cx, cy);
        node.texture.needsUpdate = true;
        return;
    }

    const isActive = state === 'active';

    // Subtle luminous lantern aura capsule behind currently sung word
    if (isActive) {
        const padX = fontPx * 0.38;
        const padY = fontPx * 0.28;
        const pillW = textW + padX * 2;
        const pillH = fontPx * 1.06 + padY * 0.35;
        const bg = ctx.createRadialGradient(cx, cy, fontPx * 0.1, cx, cy, Math.max(pillW * 0.52, 56));
        bg.addColorStop(0, 'rgba(254, 243, 199, 0.22)');
        bg.addColorStop(0.55, 'rgba(245, 158, 11, 0.11)');
        bg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.save();
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.roundRect(cx - pillW * 0.5, cy - pillH * 0.5, pillW, pillH, 22);
        ctx.fill();
        ctx.restore();
    }

    // Deep high-contrast rim shadow + subtle optical halo
    ctx.save();
    ctx.strokeStyle = colors.rimOutlineCss;
    ctx.lineWidth = Math.max(5, fontPx * 0.14);
    ctx.strokeText(text, cx, cy + 2);
    ctx.strokeStyle = colors.litGlow;
    ctx.globalAlpha = isActive ? Math.min(0.88, 0.42 + bloomNorm * 0.24 + pulse * 0.18) : 0.24;
    ctx.lineWidth = Math.max(3, fontPx * (isActive ? 0.095 : 0.05));
    ctx.strokeText(text, cx, cy);
    ctx.restore();

    // Warm ivory core with subtle sunlit gold highlight sweep
    ctx.save();
    const grad = ctx.createLinearGradient(cx - textW * 0.5, cy - fontPx * 0.45, cx + textW * 0.5, cy + fontPx * 0.45);
    grad.addColorStop(0, '#fffdf7');
    grad.addColorStop(0.55, isActive ? colors.litCore : colors.frameCss);
    grad.addColorStop(1, isActive ? colors.accentCss : colors.litCore);
    ctx.fillStyle = grad;
    ctx.globalAlpha = isActive ? 1 : 0.84;
    ctx.fillText(text, cx, cy);

    if (isActive) {
        const sweepX = cx - textW * 0.72 + textW * 1.44 * prog;
        const beamW = Math.max(32, fontPx * 0.58);
        const sheen = ctx.createLinearGradient(sweepX - beamW, cy - fontPx * 0.4, sweepX + beamW, cy + fontPx * 0.4);
        sheen.addColorStop(0, 'rgba(255,255,255,0)');
        sheen.addColorStop(0.45, 'rgba(255,255,255,0.92)');
        sheen.addColorStop(0.58, 'rgba(254,240,138,0.85)');
        sheen.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = sheen;
        ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();

    if (isActive) {
        const barW = Math.max(14, textW * Math.max(0.14, prog));
        ctx.save();
        ctx.fillStyle = colors.accentCss;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.roundRect(cx - textW * 0.5, cy + fontPx * 0.54, barW, Math.max(3.5, fontPx * 0.055), 4);
        ctx.fill();
        ctx.restore();
    }

    node.texture.needsUpdate = true;
};

/** Builds floating water-lantern word rigs framed cleanly above the open Alappuzha horizon waterline. */
export const createAlleppeyLanternRig = (params: {
    line: KeralaPreparedLine;
    upcomingText?: string;
    isCompletedState?: boolean;
    theme: Theme;
    colors: AlleppeyResolvedColors;
    lyricsFontScale: number;
    isPreviewMode: boolean;
    aspect: number;
    measureCtx: CanvasRenderingContext2D;
}): AlleppeyLanternRig | null => {
    const {
        line,
        upcomingText = '',
        isCompletedState = false,
        theme,
        colors,
        lyricsFontScale,
        isPreviewMode,
        aspect,
        measureCtx,
    } = params;
    if (line.tokens.length === 0) return null;

    const themeStack = resolveThemeFontStack(theme);
    const fontFamily = `"Cormorant Garamond", "Plus Jakarta Sans", "Noto Sans Malayalam", "Noto Serif Malayalam", "Manjari", ${themeStack}`;
    const weight = Math.max(600, resolveThemeFontWeight(theme, 700));
    const scaleFactor = Math.max(0.72, Math.min(1.5, lyricsFontScale));
    const baseFontPx = isPreviewMode ? 104 : Math.round(86 * scaleFactor);

    const aspectFit = aspect < 1 ? Math.max(0.5, aspect * 0.94) : Math.min(1.12, aspect * 0.58);
    const maxRowPx = Math.max(600, Math.round(1380 * aspectFit));
    const maxTokenPx = Math.max(400, Math.floor(1024 - baseFontPx * 1.3));

    type Piece = { tok: KeralaPreparedLine['tokens'][number]; text: string; pxW: number; rowX: number };
    const rows: Array<{ pieces: Piece[]; totalW: number }> = [];
    let fontPx = baseFontPx;

    for (let pass = 0; pass < 2; pass += 1) {
        measureCtx.font = `${weight} ${fontPx}px ${fontFamily}`;
        rows.length = 0;
        let curPieces: Piece[] = [];
        let curW = 0;
        const gap = Math.round(fontPx * 0.4);

        const pushPiece = (tok: KeralaPreparedLine['tokens'][number], text: string, hasSpaceBefore: boolean, isContinuation: boolean) => {
            const w = Math.max(24, Math.ceil(measureCtx.measureText(text).width));
            const pieceGap = hasSpaceBefore ? gap : (isContinuation ? 0 : Math.round(fontPx * 0.05));
            const needed = (curPieces.length > 0 ? pieceGap : 0) + w;
            if (curPieces.length > 0 && curW + needed > maxRowPx) {
                rows.push({ pieces: curPieces, totalW: curW });
                curPieces = [{ tok, text, pxW: w, rowX: 0 }];
                curW = w;
            } else {
                const startX = curPieces.length > 0 ? curW + pieceGap : 0;
                curPieces.push({ tok, text, pxW: w, rowX: startX });
                curW = startX + w;
            }
        };

        for (const tok of line.tokens) {
            const clean = tok.text.trim();
            if (!clean) continue;
            const hasSpace = Boolean(tok.spaceBefore);
            const fullW = measureCtx.measureText(clean).width;
            const limit = Math.min(maxRowPx, maxTokenPx);
            if (fullW > limit) {
                const chunks = wrapWordByGraphemes(
                    clean,
                    candidate => measureCtx.measureText(candidate).width,
                    limit,
                );
                for (let cIdx = 0; cIdx < chunks.length; cIdx += 1) {
                    pushPiece(tok, chunks[cIdx], cIdx === 0 && hasSpace, cIdx > 0);
                }
            } else {
                pushPiece(tok, clean, hasSpace, false);
            }
        }
        if (curPieces.length > 0) rows.push({ pieces: curPieces, totalW: curW });
        if (rows.length <= 2 || pass === 1) break;
        fontPx = Math.max(52, Math.floor(fontPx * (2.2 / rows.length)));
    }

    if (rows.length === 0) return null;

    const root = new THREE.Group();
    const words: AlleppeyWordNode[] = [];
    const disposableGeoms: THREE.BufferGeometry[] = [];
    const disposableMats: THREE.Material[] = [];
    const disposableTex: THREE.Texture[] = [];

    const rowHeight = fontPx * WORLD_PER_PX * 1.5;
    const totalH = (rows.length - 1) * rowHeight;
    const dropRingGeom = new THREE.RingGeometry(0.28, 0.39, 32);
    const dropStreakGeom = new THREE.PlaneGeometry(0.055, 1.0);
    disposableGeoms.push(dropRingGeom, dropStreakGeom);

    const anchors: THREE.Vector3[] = [];
    let gIdx = 0;
    let widestRowW = 2;

    for (let r = 0; r < rows.length; r += 1) {
        const row = rows[r];
        const rowCenterPx = row.totalW * 0.5;
        // Position lyrics just above the horizon waterline so they read cleanly above water reflections
        const baseY = 0.55 + (totalH * 0.5 - r * rowHeight);
        widestRowW = Math.max(widestRowW, row.totalW * WORLD_PER_PX);

        for (let pIdx = 0; pIdx < row.pieces.length; pIdx += 1) {
            const piece = row.pieces[pIdx];
            const baseX = (piece.rowX + piece.pxW * 0.5 - rowCenterPx) * WORLD_PER_PX;
            const frac = row.totalW > 0 ? (piece.rowX + piece.pxW * 0.5) / row.totalW - 0.5 : 0;
            const baseZ = -Math.cos(frac * Math.PI) * 0.65 - r * 0.32;

            const padX = Math.ceil(fontPx * 1.45);
            const canvasW = Math.min(2048, Math.max(256, piece.pxW + padX));
            const canvasH = Math.min(512, Math.max(196, Math.round(fontPx * 2.5)));
            const canvas = document.createElement('canvas');
            canvas.width = canvasW;
            canvas.height = canvasH;
            const ctx = canvas.getContext('2d');
            if (!ctx) continue;

            const texture = new THREE.CanvasTexture(canvas);
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.anisotropy = 4;
            texture.generateMipmaps = false;
            texture.minFilter = THREE.LinearFilter;
            texture.magFilter = THREE.LinearFilter;
            disposableTex.push(texture);

            const planeW = canvasW * WORLD_PER_PX;
            const planeH = canvasH * WORLD_PER_PX;
            const planeGeom = new THREE.PlaneGeometry(planeW, planeH);
            disposableGeoms.push(planeGeom);

            const bevelMat = new THREE.MeshBasicMaterial({
                map: texture,
                color: new THREE.Color(colors.frameCss).multiplyScalar(0.32),
                transparent: true,
                opacity: 0.5,
                depthWrite: false,
            });
            const frontMat = new THREE.MeshBasicMaterial({
                map: texture,
                transparent: true,
                opacity: isCompletedState ? 0.42 : 0.98,
                depthWrite: false,
            });
            const dropRingMat = new THREE.MeshBasicMaterial({
                color: colors.accentCss,
                transparent: true,
                opacity: 0,
                blending: THREE.AdditiveBlending,
                side: THREE.DoubleSide,
                depthWrite: false,
                depthTest: false,
            });
            const dropStreakMat = new THREE.MeshBasicMaterial({
                color: colors.lanternHex,
                transparent: true,
                opacity: 0,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
                depthTest: false,
            });
            disposableMats.push(bevelMat, frontMat, dropRingMat, dropStreakMat);

            const group = new THREE.Group();
            group.position.set(baseX, baseY - 0.16, baseZ - 0.4);
            const bevelMesh = new THREE.Mesh(planeGeom, bevelMat);
            bevelMesh.position.set(0.02, -0.02, -0.045);
            const frontMesh = new THREE.Mesh(planeGeom, frontMat);
            frontMesh.position.set(0, 0, 0.01);
            frontMesh.renderOrder = 25;
            bevelMesh.renderOrder = 24;
            group.add(bevelMesh, frontMesh);

            const dropRingMesh = new THREE.Mesh(dropRingGeom, dropRingMat);
            dropRingMesh.rotation.x = -Math.PI * 0.5;
            dropRingMesh.position.set(0, BACKWATER_SURFACE_Y - baseY + 0.06, 0);
            dropRingMesh.visible = false;
            dropRingMesh.renderOrder = 16;

            const dropStreakMesh = new THREE.Mesh(dropStreakGeom, dropStreakMat);
            dropStreakMesh.visible = false;
            dropStreakMesh.renderOrder = 16;
            group.add(dropRingMesh, dropStreakMesh);

            root.add(group);
            anchors.push(new THREE.Vector3(baseX, baseY - fontPx * WORLD_PER_PX * 0.62, baseZ - 0.08));

            const node: AlleppeyWordNode = {
                index: gIdx,
                token: piece.tok,
                text: piece.text,
                group,
                frontMesh,
                frontMat,
                bevelMesh,
                bevelMat,
                dropRingMesh,
                dropRingMat,
                dropStreakMesh,
                dropStreakMat,
                canvas,
                ctx,
                texture,
                baseX,
                baseY,
                baseZ,
                scaleSp: { x: 0.94, v: 0 },
                glideXSp: { x: -0.22, v: 0 },
                bobYSp: { x: -0.18, v: 0 },
                zSp: { x: -0.45, v: 0 },
                tiltXSp: { x: 0, v: 0 },
                tiltYSp: { x: 0, v: 0 },
                opacitySp: { x: isCompletedState ? 0.42 : 0.25, v: 0 },
                lastPaintKey: '',
                shockSpawned: isCompletedState,
            };
            paintLanternWordTexture(
                node,
                fontFamily,
                weight,
                fontPx,
                isCompletedState ? 'completedLine' : 'future',
                0,
                0,
                0.5,
                colors,
            );
            words.push(node);
            gIdx += 1;
        }
    }

    if (words.length === 0) {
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
        opacity: isCompletedState ? 0.06 : 0.2,
    });
    const activeBeamMat = new THREE.LineBasicMaterial({
        color: colors.lanternHex,
        transparent: true,
        opacity: isCompletedState ? 0 : 0.88,
        blending: THREE.AdditiveBlending,
    });
    disposableMats.push(guideLineMat, activeBeamMat);

    const guideLine = new THREE.Line(guideGeom, guideLineMat);
    const activeBeamLine = new THREE.Line(activeGeom, activeBeamMat);
    const singleRowOnly = rows.length === 1;
    guideLine.visible = singleRowOnly;
    activeBeamLine.visible = singleRowOnly;
    guideLine.renderOrder = 23;
    activeBeamLine.renderOrder = 24;
    guideLine.frustumCulled = false;
    activeBeamLine.frustumCulled = false;
    root.add(guideLine, activeBeamLine);

    // Subtle recessed upcoming lyric line preview drifting gently below primary line
    const upcomingCanvas = document.createElement('canvas');
    upcomingCanvas.width = 1024;
    upcomingCanvas.height = 96;
    const upcomingTex = new THREE.CanvasTexture(upcomingCanvas);
    upcomingTex.colorSpace = THREE.SRGBColorSpace;
    upcomingTex.generateMipmaps = false;
    upcomingTex.minFilter = THREE.LinearFilter;
    const uCtx = upcomingCanvas.getContext('2d');
    const cleanUpcoming = upcomingText.trim();
    if (uCtx && cleanUpcoming) {
        uCtx.clearRect(0, 0, upcomingCanvas.width, upcomingCanvas.height);
        const upPx = Math.round(fontPx * 0.42);
        uCtx.font = `500 ${upPx}px ${fontFamily}`;
        uCtx.textAlign = 'center';
        uCtx.textBaseline = 'middle';
        uCtx.strokeStyle = colors.rimOutlineCss;
        uCtx.lineWidth = Math.max(2.5, upPx * 0.11);
        uCtx.strokeText(cleanUpcoming, upcomingCanvas.width * 0.5, upcomingCanvas.height * 0.5, upcomingCanvas.width * 0.9);
        uCtx.fillStyle = colors.upcomingInk;
        uCtx.fillText(cleanUpcoming, upcomingCanvas.width * 0.5, upcomingCanvas.height * 0.5, upcomingCanvas.width * 0.9);
        upcomingTex.needsUpdate = true;
    }
    const upcomingGeom = new THREE.PlaneGeometry(upcomingCanvas.width * WORLD_PER_PX * 0.82, upcomingCanvas.height * WORLD_PER_PX * 0.82);
    const upcomingMat = new THREE.MeshBasicMaterial({
        map: upcomingTex,
        transparent: true,
        opacity: cleanUpcoming ? 0.52 : 0,
        depthWrite: false,
    });
    const upcomingPlane = new THREE.Mesh(upcomingGeom, upcomingMat);
    upcomingPlane.position.set(0, 0.55 - (totalH * 0.5 + rowHeight * 0.82), -0.9);
    upcomingPlane.visible = cleanUpcoming.length > 0;
    upcomingPlane.renderOrder = 22;
    disposableGeoms.push(upcomingGeom);
    disposableMats.push(upcomingMat);
    disposableTex.push(upcomingTex);
    root.add(upcomingPlane);

    const painter = (n: AlleppeyWordNode, st: 'future' | 'active' | 'past' | 'completedLine', p: number, pul: number, bl: number) => {
        paintLanternWordTexture(n, fontFamily, weight, fontPx, st, p, pul, bl, colors);
    };

    const rig: AlleppeyLanternRig = {
        root,
        words,
        guideLine,
        guideLineMat,
        activeBeamMat,
        activeBeamLine,
        upcomingPlane,
        upcomingMat,
        upcomingTex,
        curvePoints,
        wordFracs,
        isCompletedState,
        spanWorldW: widestRowW,
        dispose: () => {
            for (const g of disposableGeoms) g.dispose();
            for (const m of disposableMats) m.dispose();
            for (const t of disposableTex) t.dispose();
        },
    };
    PAINTER_MAP.set(rig, painter);
    return rig;
};

type PainterFn = (
    n: AlleppeyWordNode,
    st: 'future' | 'active' | 'past' | 'completedLine',
    prog: number,
    pulse: number,
    bloom: number,
) => void;
const PAINTER_MAP = new WeakMap<AlleppeyLanternRig, PainterFn>();

/** Advances lantern-glide word springs, entrance drift, mist exit fade, and triggers golden droplet ripples. */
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
): { activeCenterX: number; activeGlow: number } => {
    const { timeSec, dt, snapMotion, pulse, bass, textMotion, bloomNorm, colors, onWordShockwave } = params;
    const painter = PAINTER_MAP.get(rig);
    let litFrac = 0;
    let activeCenterX = 0;
    let activeCount = 0;
    let activeGlow = 0;

    for (let i = 0; i < rig.words.length; i += 1) {
        const w = rig.words[i];

        if (rig.isCompletedState) {
            painter?.(w, 'completedLine', 1, 0, bloomNorm);
            const targetOp = 0.4;
            const targetY = w.baseY + Math.sin(timeSec * 1.1 + i * 0.5) * 0.03 * textMotion;
            if (snapMotion) {
                w.group.position.set(w.baseX, targetY, w.baseZ - 0.15);
                w.frontMat.opacity = targetOp;
                w.bevelMat.opacity = targetOp * 0.4;
            } else {
                stepSpring(w.opacitySp, targetOp, 35, 10, dt);
                stepSpring(w.bobYSp, targetY - w.baseY, 60, 12, dt);
                w.group.position.set(w.baseX, w.baseY + w.bobYSp.x, w.baseZ - 0.15);
                w.frontMat.opacity = w.opacitySp.x;
                w.bevelMat.opacity = w.opacitySp.x * 0.4;
            }
            w.dropRingMesh.visible = false;
            w.dropStreakMesh.visible = false;
            continue;
        }

        const isAct = timeSec >= w.token.startTime && timeSec <= w.token.endTime;
        const isPast = timeSec > w.token.endTime;
        const span = Math.max(0.04, w.token.endTime - w.token.startTime);
        const prog = clamp01((timeSec - w.token.startTime) / span);

        if (isAct) {
            const nf = rig.wordFracs[Math.min(rig.words.length - 1, i + 1)];
            litFrac = rig.wordFracs[i] + (nf - rig.wordFracs[i]) * (prog * 0.72);
            activeCenterX += w.baseX;
            activeCount += 1;
            activeGlow = Math.max(activeGlow, 0.72 + pulse * 0.28);
            if (!w.shockSpawned) {
                w.shockSpawned = true;
                onWordShockwave?.(w.baseX, w.baseZ);
            }
        } else if (isPast) {
            litFrac = Math.max(litFrac, rig.wordFracs[i]);
            activeGlow = Math.max(activeGlow, 0.35);
        }

        const st: 'future' | 'active' | 'past' = isAct ? 'active' : isPast ? 'past' : 'future';
        painter?.(w, st, prog, pulse, bloomNorm);

        const sinceOnset = timeSec - w.token.startTime;
        if (!snapMotion && sinceOnset >= 0 && sinceOnset < 1.1) {
            const u = sinceOnset / 1.1;
            const waterDy = BACKWATER_SURFACE_Y - w.group.position.y;
            w.dropRingMesh.visible = true;
            w.dropRingMesh.position.set(0, waterDy + 0.05, 0);
            const ringScale = 0.55 + u * 4.4;
            w.dropRingMesh.scale.set(ringScale, ringScale, 1);
            w.dropRingMat.color.set(colors.accentCss);
            w.dropRingMat.opacity = (1 - u) * (1 - u) * 0.78;

            const dropT = clamp01(sinceOnset / 0.26);
            w.dropStreakMesh.visible = dropT < 1;
            w.dropStreakMesh.position.set(0, waterDy * dropT * 0.85, 0.05);
            w.dropStreakMesh.scale.y = Math.max(0.2, Math.abs(waterDy) * 0.32 * (1 - dropT));
            w.dropStreakMat.opacity = (1 - dropT) * 0.65;
        } else {
            w.dropRingMesh.visible = false;
            w.dropStreakMesh.visible = false;
        }

        // Gentle vertical elevation of active sung words + subtle natural horizontal drift
        const targetScale = isAct ? 1.07 + pulse * 0.05 * textMotion : isPast ? 1.0 : 0.96;
        const targetGlideX = isAct ? Math.sin(prog * Math.PI) * 0.06 * textMotion : 0;
        const targetBobY = isAct
            ? (0.14 + Math.sin(timeSec * 2.2 + i * 0.65) * 0.055 + bass * 0.06) * textMotion
            : Math.sin(timeSec * 1.15 + i * 0.7) * 0.04 * textMotion;
        const targetZ = isAct ? 0.52 * textMotion : isPast ? 0.08 : -0.14;
        const targetTiltX = isAct ? -0.03 * Math.sin(prog * Math.PI) * textMotion : 0;
        const targetTiltY = isAct ? 0.028 * Math.cos(timeSec * 1.6 + i) * textMotion : 0;
        const targetOpacity = isAct ? 1.0 : isPast ? 0.86 : 0.78;

        if (snapMotion) {
            w.scaleSp.x = targetScale; w.glideXSp.x = targetGlideX; w.bobYSp.x = targetBobY;
            w.zSp.x = targetZ; w.tiltXSp.x = targetTiltX; w.tiltYSp.x = targetTiltY;
            w.opacitySp.x = targetOpacity;
        } else {
            stepSpring(w.scaleSp, targetScale, 175, 16, dt);
            stepSpring(w.glideXSp, targetGlideX, 130, 15, dt);
            stepSpring(w.bobYSp, targetBobY, 95, 13, dt);
            stepSpring(w.zSp, targetZ, 135, 16, dt);
            stepSpring(w.tiltXSp, targetTiltX, 120, 14, dt);
            stepSpring(w.tiltYSp, targetTiltY, 120, 14, dt);
            stepSpring(w.opacitySp, targetOpacity, 110, 14, dt);
        }

        w.group.scale.setScalar(w.scaleSp.x);
        w.group.position.set(w.baseX + w.glideXSp.x, w.baseY + w.bobYSp.x, w.baseZ + w.zSp.x);
        w.group.rotation.set(w.tiltXSp.x, w.tiltYSp.x, 0);
        w.frontMat.opacity = w.opacitySp.x;
        w.bevelMat.opacity = w.opacitySp.x * 0.45;
    }

    if (rig.isCompletedState) {
        rig.activeBeamLine.geometry.setDrawRange(0, 0);
        return { activeCenterX: 0, activeGlow: 0.2 };
    }

    const totalPts = rig.curvePoints.length;
    const drawCount = litFrac > 0.005 ? Math.min(totalPts, Math.max(2, Math.round(totalPts * clamp01(litFrac)))) : 0;
    rig.activeBeamLine.geometry.setDrawRange(0, drawCount);
    rig.activeBeamMat.color.set(colors.lanternHex);
    rig.guideLineMat.color.set(colors.mistHex);
    return {
        activeCenterX: activeCount > 0 ? activeCenterX / activeCount : 0,
        activeGlow,
    };
};
