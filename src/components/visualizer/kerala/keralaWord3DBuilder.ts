import * as THREE from 'three';
import type { Theme } from '../../../types';
import { resolveThemeFontStack, resolveThemeFontWeight } from '../../../utils/fontStacks';
import { splitLyricGraphemes } from '../../../utils/lyrics/graphemeTiming';
import type { KeralaResolvedColors } from './keralaPalette';
import { stepSpring, type WordSpringState } from './keralaPhysics';
import type { KeralaPreparedLine } from './keralaSceneModel';

// src/components/visualizer/kerala/keralaWord3DBuilder.ts
// Builds independent 3D spatial word cards with extruded bevel planes, diagonal specular motion-graphics
// sweeps, Verci-style 3D Constellation Line-Stars at every word node, and progressive illuminated beams.

export interface Word3DNode {
    index: number;
    token: KeralaPreparedLine['tokens'][number];
    text: string;
    group: THREE.Group;
    frontMesh: THREE.Mesh;
    backBevelMesh: THREE.Mesh;
    frontMat: THREE.MeshBasicMaterial;
    backMat: THREE.MeshBasicMaterial;
    starWire: THREE.LineSegments;
    starWireMat: THREE.LineBasicMaterial;
    starSprite: THREE.Sprite;
    starSpriteMat: THREE.SpriteMaterial;
    ringMesh: THREE.Mesh;
    ringMat: THREE.MeshBasicMaterial;
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    texture: THREE.CanvasTexture;
    baseX: number;
    baseY: number;
    baseZ: number;
    starOffsetY: number;
    worldWidth: number;
    worldHeight: number;
    spring: WordSpringState;
    lastPaintKey: string;
}

export interface ConstellationRig {
    root: THREE.Group;
    words: Word3DNode[];
    baseLine: THREE.Line;
    baseLineMat: THREE.LineBasicMaterial;
    litLine: THREE.Line;
    litLineMat: THREE.LineBasicMaterial;
    travelerSprite: THREE.Sprite;
    travelerMat: THREE.SpriteMaterial;
    curvePoints: THREE.Vector3[];
    wordCurveFracs: number[];
    dispose: () => void;
}

const WORLD_UNITS_PER_PX = 0.0112;
const CURVE_SUBDIVISIONS = 140;
const clamp01 = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 1 : v);

const createDefaultWordSpring = (index: number): WordSpringState => ({
    scale: { x: 0.72, v: 0 },
    lift: { x: -1.4, v: 0 },
    zPush: { x: -4.5 - (index % 3) * 0.9, v: 0 },
    tiltX: { x: 0.35, v: 0 },
    tiltY: { x: (index % 2 === 0 ? -1 : 1) * 0.42, v: 0 },
    tiltZ: { x: (index % 2 === 0 ? -1 : 1) * 0.14, v: 0 },
    glow: { x: 0, v: 0 },
    starScale: { x: 0.4, v: 0 },
});

const paintWordTexture = (
    node: Word3DNode,
    fontFamily: string,
    weight: number,
    fontPx: number,
    state: 'future' | 'active' | 'past',
    prog: number,
    pulse: number,
    bloomNorm: number,
    colors: KeralaResolvedColors,
) => {
    const quantizedProg = state === 'active' ? Math.round(prog * 24) : state;
    const key = `${state}|${quantizedProg}|${Math.round(pulse * 10)}|${Math.round(bloomNorm * 10)}|${colors.litGlow}|${colors.highlightAccentCss}`;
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

    if (state === 'future') {
        ctx.strokeStyle = 'rgba(167, 139, 250, 0.25)';
        ctx.lineWidth = Math.max(2, fontPx * 0.05);
        ctx.strokeText(text, cx, cy);
        ctx.fillStyle = colors.unlitInk;
        ctx.fillText(text, cx, cy);
        node.texture.needsUpdate = true;
        return;
    }

    const isActive = state === 'active';
    const textW = Math.max(40, ctx.measureText(text).width);

    if (isActive) {
        // Luminous frosted-glass highlight capsule behind active word
        const padX = fontPx * 0.42;
        const padY = fontPx * 0.34;
        const pillW = textW + padX * 2;
        const pillH = fontPx * 1.14 + padY * 0.38;
        const pillGrad = ctx.createLinearGradient(cx - pillW * 0.5, cy - pillH * 0.5, cx + pillW * 0.5, cy + pillH * 0.5);
        pillGrad.addColorStop(0, 'rgba(124, 58, 237, 0.25)');
        pillGrad.addColorStop(0.5, 'rgba(253, 230, 138, 0.22)');
        pillGrad.addColorStop(1, 'rgba(52, 211, 153, 0.25)');
        ctx.save();
        ctx.fillStyle = pillGrad;
        ctx.strokeStyle = 'rgba(253, 230, 138, 0.54)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(cx - pillW * 0.5, cy - pillH * 0.5, pillW, pillH, 22);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }

    // 1. Deep shadow rim + crisp atmospheric optical stroke behind glyphs (keeps core razor-sharp)
    ctx.save();
    ctx.strokeStyle = 'rgba(3, 16, 12, 0.85)';
    ctx.lineWidth = Math.max(5, fontPx * 0.14);
    ctx.strokeText(text, cx, cy + 2);
    ctx.strokeStyle = colors.litGlow;
    ctx.globalAlpha = isActive ? Math.min(0.9, 0.52 + bloomNorm * 0.24 + pulse * 0.18) : (0.3 + bloomNorm * 0.12);
    ctx.lineWidth = Math.max(3, fontPx * (isActive ? 0.1 + bloomNorm * 0.04 : 0.065));
    ctx.strokeText(text, cx, cy);
    ctx.restore();

    // 2. Multi-stop pearl-to-gold/Kurinji gradient fill
    ctx.save();
    const grad = ctx.createLinearGradient(cx - textW * 0.5, cy - fontPx * 0.45, cx + textW * 0.5, cy + fontPx * 0.45);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.5, isActive ? colors.litCore : colors.frameCss);
    grad.addColorStop(1, isActive ? colors.highlightAccentCss : colors.litCore);
    ctx.fillStyle = grad;
    ctx.globalAlpha = isActive ? 1 : 0.9;
    ctx.fillText(text, cx, cy);

    // 3. Diagonal motion-graphics optical sheen sweep clipped to lit glyph silhouette
    if (isActive) {
        const sweepX = cx - textW * 0.75 + textW * 1.5 * prog;
        const beamW = Math.max(36, fontPx * 0.65);
        const sheen = ctx.createLinearGradient(sweepX - beamW, cy - fontPx * 0.4, sweepX + beamW, cy + fontPx * 0.4);
        sheen.addColorStop(0, 'rgba(255,255,255,0)');
        sheen.addColorStop(0.45, 'rgba(255,255,255,0.92)');
        sheen.addColorStop(0.55, 'rgba(254,240,138,0.85)');
        sheen.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = sheen;
        ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();

    // 4. Sweeping kinetic underline needle under active word
    if (isActive) {
        const barW = Math.max(14, textW * Math.max(0.16, prog));
        const barX = cx - textW * 0.5;
        const barY = cy + fontPx * 0.54;
        ctx.save();
        ctx.fillStyle = colors.highlightAccentCss;
        ctx.globalAlpha = 0.95;
        ctx.beginPath();
        ctx.roundRect(barX, barY, barW, Math.max(5, fontPx * 0.065), 4);
        ctx.fill();
        ctx.restore();
    }

    node.texture.needsUpdate = true;
};

/**
 * Compiles one lyric phrase into an expressive 3D word constellation:
 * each word receives its own 3D mesh, extruded bevel plane, 3D wireframe star + optical flare,
 * and shared smooth Catmull-Rom star-line trajectory.
 */
export const createConstellationRigForLine = (params: {
    line: KeralaPreparedLine;
    theme: Theme;
    colors: KeralaResolvedColors;
    lyricsFontScale: number;
    isPreviewMode: boolean;
    aspect: number;
    wireStarGeom: THREE.BufferGeometry;
    lineStarTexture: THREE.CanvasTexture;
    measureCtx: CanvasRenderingContext2D;
}): ConstellationRig | null => {
    const {
        line,
        theme,
        colors,
        lyricsFontScale,
        isPreviewMode,
        aspect,
        wireStarGeom,
        lineStarTexture,
        measureCtx,
    } = params;

    if (line.tokens.length === 0) return null;

    const themeStack = resolveThemeFontStack(theme);
    const fontFamily = `"Cormorant Garamond", "Plus Jakarta Sans", "Noto Serif Malayalam", "Manjari", ${themeStack}`;
    const weight = Math.max(700, resolveThemeFontWeight(theme, 800));
    const scaleFactor = Math.max(0.72, Math.min(1.5, lyricsFontScale));
    const baseFontPx = isPreviewMode ? 116 : Math.round(92 * scaleFactor);

    // Measure + wrap words in virtual layout coordinates (px), fitting both portrait and wide viewports
    const aspectFit = aspect < 1 ? Math.max(0.52, aspect * 0.95) : Math.min(1.12, aspect * 0.58);
    const virtualMaxRowPx = Math.max(620, Math.round(1460 * aspectFit));
    const maxTokenCanvasPx = Math.max(420, Math.floor(1024 - baseFontPx * 1.25));

    type LayoutPiece = {
        tok: KeralaPreparedLine['tokens'][number];
        text: string;
        pxWidth: number;
        row: number;
        rowX: number;
    };

    const rows: Array<{ pieces: LayoutPiece[]; totalW: number }> = [];
    let currentFontPx = baseFontPx;

    for (let pass = 0; pass < 2; pass += 1) {
        measureCtx.font = `${weight} ${currentFontPx}px ${fontFamily}`;
        rows.length = 0;
        let curPieces: LayoutPiece[] = [];
        let curW = 0;
        const wordGapPx = Math.round(currentFontPx * 0.42);

        const pushPiece = (tok: KeralaPreparedLine['tokens'][number], text: string) => {
            const w = Math.max(24, Math.ceil(measureCtx.measureText(text).width));
            const needed = (curPieces.length > 0 ? wordGapPx : 0) + w;
            if (curPieces.length > 0 && curW + needed > virtualMaxRowPx) {
                rows.push({ pieces: curPieces, totalW: curW });
                curPieces = [{ tok, text, pxWidth: w, row: rows.length, rowX: 0 }];
                curW = w;
            } else {
                const startX = curPieces.length > 0 ? curW + wordGapPx : 0;
                curPieces.push({ tok, text, pxWidth: w, row: rows.length, rowX: startX });
                curW = startX + w;
            }
        };

        for (const tok of line.tokens) {
            const clean = tok.text.trim();
            if (!clean) continue;
            const fullW = measureCtx.measureText(clean).width;
            const tokenLimit = Math.min(virtualMaxRowPx, maxTokenCanvasPx);
            if (fullW > tokenLimit) {
                const glyphs = splitLyricGraphemes(clean);
                let chunk = '';
                for (const g of glyphs) {
                    const nextChunk = chunk + g;
                    if (chunk && measureCtx.measureText(nextChunk).width > tokenLimit) {
                        pushPiece(tok, chunk);
                        chunk = g;
                    } else {
                        chunk = nextChunk;
                    }
                }
                if (chunk) pushPiece(tok, chunk);
            } else {
                pushPiece(tok, clean);
            }
        }
        if (curPieces.length > 0) rows.push({ pieces: curPieces, totalW: curW });

        if (rows.length <= 2 || pass === 1) break;
        currentFontPx = Math.max(54, Math.floor(currentFontPx * (2.2 / rows.length)));
    }

    if (rows.length === 0) return null;

    const root = new THREE.Group();
    const words: Word3DNode[] = [];
    const disposableGeometries: THREE.BufferGeometry[] = [];
    const disposableMaterials: THREE.Material[] = [];
    const disposableTextures: THREE.Texture[] = [];

    const rowHeightWorld = currentFontPx * WORLD_UNITS_PER_PX * 1.56;
    const totalRowsH = (rows.length - 1) * rowHeightWorld;
    const ringGeom = new THREE.RingGeometry(0.24, 0.31, 32);
    disposableGeometries.push(ringGeom);

    let globalIdx = 0;
    const starWorldAnchors: THREE.Vector3[] = [];

    for (let r = 0; r < rows.length; r += 1) {
        const row = rows[r];
        const rowCenterPx = row.totalW * 0.5;
        const rowY = 1.65 + totalRowsH * 0.5 - r * rowHeightWorld;

        for (const piece of row.pieces) {
            const canvasW = Math.min(1024, Math.max(256, Math.ceil((piece.pxWidth + currentFontPx * 1.25) / 8) * 8));
            const canvasH = Math.min(512, Math.max(192, Math.ceil((currentFontPx * 2.15) / 8) * 8));

            const canvas = document.createElement('canvas');
            canvas.width = canvasW;
            canvas.height = canvasH;
            const ctx = canvas.getContext('2d');
            if (!ctx) continue;

            const texture = new THREE.CanvasTexture(canvas);
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.anisotropy = 4;
            disposableTextures.push(texture);

            const worldWidth = canvasW * WORLD_UNITS_PER_PX;
            const worldHeight = canvasH * WORLD_UNITS_PER_PX;
            const planeGeom = new THREE.PlaneGeometry(worldWidth, worldHeight);
            disposableGeometries.push(planeGeom);

            const frontMat = new THREE.MeshBasicMaterial({
                map: texture,
                transparent: true,
                depthWrite: false,
                fog: false,
                side: THREE.DoubleSide,
            });
            const backMat = new THREE.MeshBasicMaterial({
                map: texture,
                color: colors.kurinjiHex,
                transparent: true,
                opacity: 0.45,
                depthWrite: false,
                fog: false,
                side: THREE.DoubleSide,
            });
            disposableMaterials.push(frontMat, backMat);

            const frontMesh = new THREE.Mesh(planeGeom, frontMat);
            frontMesh.renderOrder = 26;
            const backBevelMesh = new THREE.Mesh(planeGeom, backMat);
            backBevelMesh.position.set(0.06, -0.06, -0.18);
            backBevelMesh.renderOrder = 25;
            const deepShadowMat = new THREE.MeshBasicMaterial({
                map: texture,
                color: colors.ridgeNearHex,
                transparent: true,
                opacity: 0.56,
                depthWrite: false,
                fog: false,
                side: THREE.DoubleSide,
            });
            disposableMaterials.push(deepShadowMat);
            const deepShadowMesh = new THREE.Mesh(planeGeom, deepShadowMat);
            deepShadowMesh.position.set(0.12, -0.12, -0.34);
            deepShadowMesh.renderOrder = 24;

            const starOffsetY = -currentFontPx * WORLD_UNITS_PER_PX * 0.68;
            const starWireMat = new THREE.LineBasicMaterial({
                color: colors.frameHex,
                transparent: true,
                opacity: 0.55,
            });
            const starWire = new THREE.LineSegments(wireStarGeom, starWireMat);
            starWire.position.set(0, starOffsetY, -0.06);
            starWire.scale.setScalar(0.24);
            starWire.renderOrder = 28;
            disposableMaterials.push(starWireMat);

            const starSpriteMat = new THREE.SpriteMaterial({
                map: lineStarTexture,
                color: 0xffffff,
                transparent: true,
                opacity: 0.65,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
                fog: false,
            });
            const starSprite = new THREE.Sprite(starSpriteMat);
            starSprite.position.set(0, starOffsetY, -0.04);
            starSprite.scale.setScalar(0.65);
            starSprite.renderOrder = 29;
            disposableMaterials.push(starSpriteMat);

            const ringMat = new THREE.MeshBasicMaterial({
                color: colors.highlightAccentCss,
                transparent: true,
                opacity: 0,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
                side: THREE.DoubleSide,
            });
            const ringMesh = new THREE.Mesh(ringGeom, ringMat);
            ringMesh.position.set(0, starOffsetY, -0.05);
            ringMesh.renderOrder = 27;
            disposableMaterials.push(ringMat);

            // Real staggered 3D spatial placement (organic Verci constellation arc + depth wave)
            const centerPx = piece.rowX + piece.pxWidth * 0.5 - rowCenterPx;
            const baseX = centerPx * WORLD_UNITS_PER_PX;
            const arcDip = -Math.pow(Math.min(1.4, Math.abs(baseX) / 9), 2) * 0.36;
            const waveY = Math.sin(globalIdx * 1.18 + r * 0.8) * 0.24;
            const baseY = rowY + arcDip + waveY;
            const baseZ = 2.1 + Math.cos(globalIdx * 1.35) * 1.15 - Math.abs(baseX) * 0.08;

            const group = new THREE.Group();
            group.position.set(baseX, baseY, baseZ);
            group.add(deepShadowMesh, backBevelMesh, frontMesh, starWire, starSprite, ringMesh);
            root.add(group);

            starWorldAnchors.push(new THREE.Vector3(baseX, baseY + starOffsetY, baseZ - 0.06));

            const node: Word3DNode = {
                index: globalIdx,
                token: piece.tok,
                text: piece.text,
                group,
                frontMesh,
                backBevelMesh,
                frontMat,
                backMat,
                starWire,
                starWireMat,
                starSprite,
                starSpriteMat,
                ringMesh,
                ringMat,
                canvas,
                ctx,
                texture,
                baseX,
                baseY,
                baseZ,
                starOffsetY,
                worldWidth,
                worldHeight,
                spring: createDefaultWordSpring(globalIdx),
                lastPaintKey: '',
            };
            paintWordTexture(node, fontFamily, weight, currentFontPx, 'future', 0, 0, 0.5, colors);
            words.push(node);
            globalIdx += 1;
        }
    }

    if (words.length === 0 || starWorldAnchors.length === 0) {
        for (const g of disposableGeometries) g.dispose();
        for (const m of disposableMaterials) m.dispose();
        for (const t of disposableTextures) t.dispose();
        return null;
    }

    // Build Verci-style 3D Catmull-Rom Constellation Filaments spanning all word stars
    let curvePoints: THREE.Vector3[];
    const wordCurveFracs: number[] = [];
    if (starWorldAnchors.length === 1) {
        const s = starWorldAnchors[0];
        const pL = new THREE.Vector3(s.x - 3.6, s.y - 0.3, s.z - 0.4);
        const pR = new THREE.Vector3(s.x + 3.6, s.y + 0.3, s.z - 0.4);
        const curve = new THREE.CatmullRomCurve3([pL, s.clone(), pR]);
        curvePoints = curve.getPoints(CURVE_SUBDIVISIONS);
        wordCurveFracs.push(0.5);
    } else {
        const curve = new THREE.CatmullRomCurve3(starWorldAnchors, false, 'centripetal', 0.45);
        curvePoints = curve.getPoints(CURVE_SUBDIVISIONS);
        const denom = Math.max(1, starWorldAnchors.length - 1);
        for (let i = 0; i < starWorldAnchors.length; i += 1) {
            wordCurveFracs.push(i / denom);
        }
    }

    const baseCurveGeom = new THREE.BufferGeometry().setFromPoints(curvePoints);
    const litCurveGeom = new THREE.BufferGeometry().setFromPoints(curvePoints);
    litCurveGeom.setDrawRange(0, 0);
    disposableGeometries.push(baseCurveGeom, litCurveGeom);

    const baseLineMat = new THREE.LineBasicMaterial({
        color: colors.mistHex,
        transparent: true,
        opacity: 0.28,
    });
    const litLineMat = new THREE.LineBasicMaterial({
        color: colors.highlightAccentCss,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
    });
    disposableMaterials.push(baseLineMat, litLineMat);

    const baseLine = new THREE.Line(baseCurveGeom, baseLineMat);
    const litLine = new THREE.Line(litCurveGeom, litLineMat);
    baseLine.renderOrder = 23;
    litLine.renderOrder = 24;
    baseLine.frustumCulled = false;
    litLine.frustumCulled = false;

    const travelerMat = new THREE.SpriteMaterial({
        map: lineStarTexture,
        color: colors.highlightAccentCss,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
    });
    const travelerSprite = new THREE.Sprite(travelerMat);
    travelerSprite.scale.setScalar(1.1);
    travelerSprite.renderOrder = 30;
    disposableMaterials.push(travelerMat);

    root.add(baseLine, litLine, travelerSprite);

    const updateOrPaintWord = (node: Word3DNode, state: 'future' | 'active' | 'past', prog: number, pulse: number, bloomNorm: number) => {
        paintWordTexture(node, fontFamily, weight, currentFontPx, state, prog, pulse, bloomNorm, colors);
    };

    const rig: ConstellationRig = {
        root,
        words,
        baseLine,
        baseLineMat,
        litLine,
        litLineMat,
        travelerSprite,
        travelerMat,
        curvePoints,
        wordCurveFracs,
        dispose: () => {
            for (const g of disposableGeometries) g.dispose();
            for (const m of disposableMaterials) m.dispose();
            for (const t of disposableTextures) t.dispose();
        },
    };

    // Attach internal painter helper cleanly without extra exports
    WORD_PAINTER_MAP.set(rig, updateOrPaintWord);
    return rig;
};

type WordPainterFn = (node: Word3DNode, state: 'future' | 'active' | 'past', prog: number, pulse: number, bloomNorm: number) => void;
const WORD_PAINTER_MAP = new WeakMap<ConstellationRig, WordPainterFn>();

/** Advances 6-DOF spring physics on each 3D word node + illuminates Verci Constellation Line Stars along the active phrase. */
export const updateConstellationRigFrame = (
    rig: ConstellationRig,
    params: {
        timeSec: number;
        dt: number;
        snapMotion: boolean;
        pulse: number;
        bass: number;
        textMotion: number;
        bloomNorm: number;
        colors: KeralaResolvedColors;
    },
) => {
    const { timeSec, dt, snapMotion, pulse, bass, textMotion, bloomNorm, colors } = params;
    const painter = WORD_PAINTER_MAP.get(rig);
    const words = rig.words;
    if (words.length === 0) return;

    const frameColor = new THREE.Color(colors.frameCss);
    const accentColor = new THREE.Color(colors.highlightAccentCss);
    let litFraction = 0;

    for (let i = 0; i < words.length; i += 1) {
        const w = words[i];
        const tok = w.token;
        const isActive = timeSec >= tok.startTime && timeSec <= tok.endTime;
        const isPast = timeSec > tok.endTime;
        const span = Math.max(0.04, tok.endTime - tok.startTime);
        const prog = clamp01((timeSec - tok.startTime) / span);
        const wordFrac = rig.wordCurveFracs[i];

        if (isActive) {
            const nextFrac = rig.wordCurveFracs[Math.min(words.length - 1, i + 1)];
            litFraction = wordFrac + (nextFrac - wordFrac) * (prog * 0.65);
        } else if (isPast) {
            litFraction = Math.max(litFraction, wordFrac);
        }

        const state: 'future' | 'active' | 'past' = isActive ? 'active' : (isPast ? 'past' : 'future');
        painter?.(w, state, prog, pulse, bloomNorm);

        // True 6-DOF spring target: words fly forward along Z, bank in X/Y/Z on vocal trigger, & pop Verci stars
        const targetScale = isActive
            ? (1 + (0.22 + pulse * 0.14) * Math.max(0.2, textMotion))
            : (isPast ? 1.03 : 0.92);
        const targetLift = isActive
            ? (Math.sin(prog * Math.PI) * 0.34 * textMotion)
            : (isPast ? 0.04 : -0.14);
        const targetZPush = isActive
            ? ((1.35 + bass * 0.9) * Math.max(0.2, textMotion))
            : (isPast ? 0.18 : -0.95);
        const targetTiltY = isActive
            ? (Math.cos(prog * Math.PI) * 0.18 * (i % 2 === 0 ? 1 : -1) * textMotion)
            : (isPast ? Math.sin(timeSec * 1.1 + i) * 0.05 * textMotion : 0.12 * (i % 2 === 0 ? 1 : -1) * textMotion);
        const targetTiltX = isActive
            ? (-0.12 * Math.sin(prog * Math.PI) * textMotion)
            : (isPast ? 0 : 0.08 * textMotion);
        const targetTiltZ = isActive
            ? (Math.sin((i + 1) * 1.7) * 0.065 * (1 - prog * 0.4) * textMotion)
            : 0;
        const targetStarScale = isActive
            ? (1.55 + Math.sin(prog * Math.PI) * 0.95 + bass * 0.7)
            : (isPast ? 0.92 : 0.38);

        const sp = w.spring;
        if (snapMotion) {
            sp.scale.x = targetScale; sp.scale.v = 0;
            sp.lift.x = targetLift; sp.lift.v = 0;
            sp.zPush.x = targetZPush; sp.zPush.v = 0;
            sp.tiltX.x = targetTiltX; sp.tiltX.v = 0;
            sp.tiltY.x = targetTiltY; sp.tiltY.v = 0;
            sp.tiltZ.x = targetTiltZ; sp.tiltZ.v = 0;
            sp.starScale.x = targetStarScale; sp.starScale.v = 0;
        } else {
            stepSpring(sp.scale, targetScale, 260, 12, dt);
            stepSpring(sp.lift, targetLift, 210, 13, dt);
            stepSpring(sp.zPush, targetZPush, 185, 12.5, dt);
            stepSpring(sp.tiltX, targetTiltX, 165, 13, dt);
            stepSpring(sp.tiltY, targetTiltY, 155, 13, dt);
            stepSpring(sp.tiltZ, targetTiltZ, 175, 13.5, dt);
            stepSpring(sp.starScale, targetStarScale, 265, 12, dt);
        }

        const floatY = snapMotion ? 0 : Math.sin(timeSec * 1.6 + i * 0.9) * 0.08 * textMotion;
        w.group.position.set(w.baseX, w.baseY + sp.lift.x + floatY, w.baseZ + sp.zPush.x);
        w.group.rotation.set(sp.tiltX.x, sp.tiltY.x, sp.tiltZ.x);
        w.group.scale.setScalar(Math.max(0.25, sp.scale.x));

        // Synchronize back extruded bevel color & depth parallax
        w.backMat.color.setHex(isActive ? colors.kurinjiRimHex : colors.kurinjiHex);
        w.backMat.opacity = isActive ? 0.55 : (isPast ? 0.35 : 0.14);

        // Animate word Verci Constellation Line-Star & optical shockwave ring
        const starRot = snapMotion ? i * 0.4 : timeSec * (isActive ? 2.4 : 0.6) + i;
        w.starWire.rotation.set(starRot * 0.4, starRot, starRot * 0.25);
        w.starWire.scale.setScalar(0.22 * sp.starScale.x);
        w.starWireMat.color.copy(isActive ? accentColor : frameColor);
        w.starWireMat.opacity = isActive ? 0.98 : (isPast ? 0.72 : 0.26);

        w.starSprite.scale.setScalar((isActive ? 1.15 : isPast ? 0.62 : 0.34) * (0.7 + bloomNorm * 0.45));
        w.starSpriteMat.opacity = isActive ? (0.88 + pulse * 0.12) : (isPast ? 0.52 : 0.18);

        if (isActive && prog < 0.75) {
            const rp = prog / 0.75;
            w.ringMesh.visible = true;
            w.ringMesh.scale.setScalar(0.6 + rp * 2.8);
            w.ringMat.opacity = (1 - rp) * 0.75;
            w.ringMat.color.copy(accentColor);
        } else {
            w.ringMesh.visible = false;
        }
    }

    const totalCurvePts = rig.curvePoints.length;
    const drawCount = Math.min(totalCurvePts, Math.max(0, Math.round(clamp01(litFraction) * totalCurvePts)));
    rig.litLine.geometry.setDrawRange(0, drawCount);
    rig.baseLineMat.color.setHex(colors.mistHex);
    rig.litLineMat.color.copy(accentColor);

    if (drawCount > 0) {
        const tipPt = rig.curvePoints[Math.min(totalCurvePts - 1, drawCount - 1)];
        rig.travelerSprite.visible = true;
        rig.travelerSprite.position.copy(tipPt);
        rig.travelerSprite.scale.setScalar(0.95 + bass * 0.85 + bloomNorm * 0.4);
        rig.travelerMat.color.copy(accentColor);
    } else {
        rig.travelerSprite.visible = false;
    }
};
