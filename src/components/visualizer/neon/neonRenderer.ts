import type { Line, Theme, Word } from '../../../types';
import { resolveThemeFontStack, resolveThemeFontWeight } from '../../../utils/fontStacks';
import { segmentGraphemes } from '../graphemeSegmenter';
import type { NeonResolvedColors } from './neonPalette';
import type { NeonTuning } from './types';

// src/components/visualizer/neon/neonRenderer.ts
// Draws additive gas-discharge neon tube typography, reactive laser fans, and side EQ towers.

export interface NeonAudioLevels {
    bass: number;
    mid: number;
    treble: number;
}

export interface NeonPreparedLine {
    line: Line;
    tokens: NeonWordToken[];
}

interface NeonWordToken {
    text: string;
    startTime: number;
    endTime: number;
}

interface MeasuredNeonItem {
    text: string;
    token: NeonWordToken;
    width: number;
    x: number;
}

interface MeasuredNeonRow {
    items: MeasuredNeonItem[];
    width: number;
}

export interface NeonFrameInput {
    ctx: CanvasRenderingContext2D;
    width: number;
    height: number;
    timeSec: number;
    audioPower: number;
    audioLevels: NeonAudioLevels;
    theme: Theme;
    colors: NeonResolvedColors;
    tuning: NeonTuning;
    activeLine: NeonPreparedLine | null;
    nextLine: NeonPreparedLine | null;
    lyricsFontScale: number;
    showText: boolean;
    isPreviewMode: boolean;
    seeThrough: boolean;
    songTitle: string;
    songArtist: string;
    staticMode: boolean;
    reducedMotion: boolean;
    waitingLabel: string;
}

const CJK_CHAR_RE = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
const CLOSING_PUNCT_RE = /^[,.;:!?\])}'"\u3001\u3002\uff01\uff1f\uff0c\uff1b\uff1a]/;
const OPENING_SPACELESS_RE = /[(\[{'"\s]$/;
const ROW_LAYOUT_CACHE = new WeakMap<NeonPreparedLine, { key: string; rows: MeasuredNeonRow[] }>();

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

const normalizeAudio = (value: number): number => clamp01(value > 1 ? value / 255 : value);

/** Converts a timed lyric line into word tokens for Neon tube ignition animation. */
export const prepareNeonLine = (line: Line | null | undefined): NeonPreparedLine | null => {
    if (!line) return null;
    if (line.words && line.words.length > 0) {
        return {
            line,
            tokens: line.words.map((word: Word) => ({
                text: word.text,
                startTime: word.startTime,
                endTime: Math.max(word.startTime + 0.04, word.endTime),
            })),
        };
    }
    const start = line.startTime;
    const end = Math.max(start + 0.6, line.endTime || start + 3.2);
    const trimmed = line.fullText.trim();
    if (!trimmed) return null;

    const rawTokens: string[] = [];
    let buffer = '';
    for (const seg of segmentGraphemes(trimmed)) {
        if (CJK_CHAR_RE.test(seg)) {
            if (buffer) {
                rawTokens.push(buffer);
                buffer = '';
            }
            rawTokens.push(seg);
        } else if (/\s/.test(seg)) {
            if (buffer) {
                rawTokens.push(buffer + ' ');
                buffer = '';
            } else if (rawTokens.length > 0) {
                rawTokens[rawTokens.length - 1] += ' ';
            }
        } else {
            buffer += seg;
        }
    }
    if (buffer) rawTokens.push(buffer);

    const step = (end - start) / Math.max(1, rawTokens.length);
    return {
        line,
        tokens: rawTokens.map((text, idx) => ({
            text,
            startTime: start + idx * step,
            endTime: start + (idx + 1) * step,
        })),
    };
};

const needsTrailingSpace = (currentText: string, nextText: string): boolean => {
    if (!currentText || !nextText) return false;
    if (/\s$/.test(currentText) || /^\s/.test(nextText)) return false;
    if (OPENING_SPACELESS_RE.test(currentText) || CLOSING_PUNCT_RE.test(nextText)) return false;
    const curLast = currentText.trimEnd().slice(-1);
    const nextFirst = nextText.trimStart().slice(0, 1);
    return !(CJK_CHAR_RE.test(curLast) && CJK_CHAR_RE.test(nextFirst));
};

const measureRows = (
    ctx: CanvasRenderingContext2D,
    prepared: NeonPreparedLine,
    font: string,
    maxWidth: number,
): MeasuredNeonRow[] => {
    const fontStatus = typeof document !== 'undefined' && document.fonts ? document.fonts.status : 'loaded';
    const key = `${fontStatus}|${font}|${Math.round(maxWidth)}`;
    const cached = ROW_LAYOUT_CACHE.get(prepared);
    if (cached && cached.key === key) return cached.rows;

    ctx.font = font;
    const rows: MeasuredNeonRow[] = [];
    let currentItems: MeasuredNeonItem[] = [];
    let currentWidth = 0;

    for (let i = 0; i < prepared.tokens.length; i++) {
        const token = prepared.tokens[i];
        const nextToken = prepared.tokens[i + 1];
        const drawText = nextToken && needsTrailingSpace(token.text, nextToken.text) ? `${token.text} ` : token.text;
        const w = Math.max(4, ctx.measureText(drawText).width);

        if (currentItems.length > 0 && currentWidth + w > maxWidth) {
            rows.push({ items: currentItems, width: currentWidth });
            currentItems = [];
            currentWidth = 0;
        }
        currentItems.push({ text: drawText, token, width: w, x: currentWidth });
        currentWidth += w;
    }
    if (currentItems.length > 0) rows.push({ items: currentItems, width: currentWidth });

    ROW_LAYOUT_CACHE.set(prepared, { key, rows });
    return rows;
};

const drawLaserStage = (input: NeonFrameInput, motionFactor: number): void => {
    const { ctx, width, height, timeSec, audioLevels, colors, tuning, isPreviewMode } = input;
    const bass = normalizeAudio(audioLevels.bass);
    const mid = normalizeAudio(audioLevels.mid);
    const treble = normalizeAudio(audioLevels.treble);
    const t = timeSec * Math.max(0.1, tuning.laserSpeed);

    // Horizon neon rail glow
    const railY = height * 0.84;
    const railGrad = ctx.createLinearGradient(0, railY - 18, 0, railY + 26);
    railGrad.addColorStop(0, 'transparent');
    railGrad.addColorStop(0.5, colors.beamLine);
    railGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = railGrad;
    ctx.fillRect(0, railY - 18, width, 44);

    // Sweeping 2D laser fans anchored cleanly at bottom corners
    if (!isPreviewMode && motionFactor > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const beamCount = 5;
        for (let side = 0; side < 2; side++) {
            const ox = side === 0 ? width * 0.08 : width * 0.92;
            const oy = height * 0.96;
            for (let i = 0; i < beamCount; i++) {
                const phase = t * (0.7 + i * 0.14) + side * 2.1 + i * 0.85;
                const angle = side === 0
                    ? -Math.PI * 0.42 + Math.sin(phase) * 0.34
                    : -Math.PI * 0.58 + Math.sin(phase) * 0.34;
                const reach = Math.hypot(width, height) * 0.92;
                ctx.strokeStyle = i % 2 === 0 ? colors.primaryTube : colors.secondaryTube;
                ctx.globalAlpha = (0.06 + (i % 2 === 0 ? bass : mid) * 0.14) * clamp01(tuning.pulseIntensity);
                ctx.lineWidth = 1.6 + bass * 1.4;
                ctx.beginPath();
                ctx.moveTo(ox, oy);
                ctx.lineTo(ox + Math.cos(angle) * reach, oy + Math.sin(angle) * reach);
                ctx.stroke();
            }
        }
        ctx.restore();
    }

    // Twin edge neon EQ bar rails
    const cols = isPreviewMode ? 10 : 18;
    const barGap = 4;
    const barW = Math.max(4, Math.min(18, (width * 0.72) / cols - barGap));
    const totalW = cols * (barW + barGap) - barGap;
    const startX = (width - totalW) * 0.5;
    const maxBarH = Math.max(12, height * (0.065 + bass * 0.04));

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < cols; i++) {
        const norm = i / Math.max(1, cols - 1);
        const energy = norm < 0.35 ? bass : (norm < 0.7 ? mid : treble);
        const wave = 0.25 + 0.75 * Math.abs(Math.sin(t * 2.6 + i * 0.55));
        const bh = Math.max(3, maxBarH * clamp01(energy * 0.9 + wave * 0.35));
        const bx = startX + i * (barW + barGap);
        const by = height * 0.89 - bh;
        ctx.fillStyle = i % 2 === 0 ? colors.primaryTube : colors.secondaryTube;
        ctx.globalAlpha = 0.28 + energy * 0.48;
        ctx.fillRect(bx, by, barW, bh);
        ctx.fillStyle = colors.coreWhite;
        ctx.globalAlpha = 0.65;
        ctx.fillRect(bx, by, barW, 2);
    }
    ctx.restore();
};

/** Paints one 2D animated frame of the Neon gas-discharge lyric visualizer. */
export const drawNeonFrame = (input: NeonFrameInput): void => {
    const {
        ctx,
        width,
        height,
        timeSec,
        audioPower,
        audioLevels,
        theme,
        colors,
        tuning,
        activeLine,
        nextLine,
        lyricsFontScale,
        showText,
        isPreviewMode,
        seeThrough,
        songTitle,
        songArtist,
        staticMode,
        reducedMotion,
        waitingLabel,
    } = input;

    ctx.clearRect(0, 0, width, height);

    if (!seeThrough) {
        const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
        bgGrad.addColorStop(0, colors.bgTop);
        bgGrad.addColorStop(1, colors.bgBottom);
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, width, height);
    }

    const motionFactor = staticMode || reducedMotion ? 0 : 1;
    const power = normalizeAudio(audioPower);
    const bass = normalizeAudio(audioLevels.bass);
    const pulse = clamp01(power * 0.6 + bass * 0.6) * tuning.pulseIntensity;

    // Subtle radial neon aura centered behind active line
    const aura = ctx.createRadialGradient(
        width * 0.5,
        height * 0.46,
        Math.max(20, width * 0.04),
        width * 0.5,
        height * 0.46,
        Math.max(width, height) * (0.48 + pulse * 0.08),
    );
    aura.addColorStop(0, colors.beamLine);
    aura.addColorStop(1, 'transparent');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, width, height);

    if (tuning.laserHorizon) {
        drawLaserStage(input, motionFactor);
    }

    // Minimal corner Neon sign signifier (responsive so portrait screens never overlap)
    if (!isPreviewMode && (songTitle || songArtist)) {
        const padX = Math.max(18, width * 0.04);
        const padY = Math.max(18, height * 0.04);
        const hudSize = Math.max(10, Math.min(14, Math.round(height * 0.017)));
        const metaText = `${songTitle}${songArtist ? ` — ${songArtist}` : ''}`.toUpperCase();
        const maxHudW = Math.max(120, width - padX * 2);
        ctx.save();
        ctx.font = `700 ${hudSize}px ui-monospace, Consolas, monospace`;
        ctx.textBaseline = 'top';
        ctx.fillStyle = colors.primaryTube;
        ctx.textAlign = 'left';
        ctx.fillText('NEON TUBE // LIVE', padX, padY);
        const leftW = ctx.measureText('NEON TUBE // LIVE').width;
        const rightW = ctx.measureText(metaText).width;
        ctx.fillStyle = colors.mutedHud;
        if (leftW + rightW + 24 <= maxHudW) {
            ctx.textAlign = 'right';
            ctx.fillText(metaText, width - padX, padY);
        } else {
            ctx.textAlign = 'left';
            ctx.fillText(metaText, padX, padY + hudSize * 1.45, maxHudW);
        }
        ctx.restore();
    }

    if (!showText) return;

    const scale = Math.max(0.72, Math.min(1.6, lyricsFontScale));
    const baseSize = isPreviewMode
        ? Math.max(18, Math.round(height * 0.145))
        : Math.max(26, Math.min(72, Math.round(Math.min(width * 0.052, height * 0.075) * scale)));
    const fontFamily = resolveThemeFontStack(theme);
    const weight = Math.max(700, resolveThemeFontWeight(theme, 700));
    const font = `${weight} ${baseSize}px ${fontFamily}`;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    if (!activeLine || activeLine.tokens.length === 0) {
        ctx.save();
        ctx.font = font;
        ctx.textAlign = 'center';
        ctx.fillStyle = colors.unlitFill;
        ctx.fillText(waitingLabel, width * 0.5, height * 0.46, width * 0.86);
        ctx.restore();
        return;
    }

    const maxTextWidth = width * 0.82;
    const rows = measureRows(ctx, activeLine, font, maxTextWidth);
    const lineHeight = baseSize * 1.24;
    const totalHeight = rows.length * lineHeight;
    const centerY = height * (isPreviewMode ? 0.44 : 0.43);
    const startY = centerY - totalHeight * 0.5 + lineHeight * 0.5;
    const glowScale = clamp01(tuning.tubeGlow / 2);

    ctx.save();
    ctx.font = font;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    for (let r = 0; r < rows.length; r++) {
        const row = rows[r];
        const rowX = (width - row.width) * 0.5;
        const rowY = startY + r * lineHeight;

        for (const item of row.items) {
            const { token } = item;
            const span = Math.max(0.05, token.endTime - token.startTime);
            const prog = clamp01((timeSec - token.startTime) / span);
            const activeWindow = timeSec >= token.startTime && timeSec <= token.endTime;
            const isPast = timeSec > token.endTime;
            const x = rowX + item.x;
            const kickY = motionFactor > 0 && activeWindow ? -Math.sin(prog * Math.PI) * 5 * clamp01(tuning.pulseIntensity) : 0;
            const y = rowY + kickY;

            // Unlit gas tube shell
            if (!isPast && !activeWindow) {
                if (tuning.tubeOutline) {
                    ctx.strokeStyle = colors.primaryTube;
                    ctx.globalAlpha = 0.28;
                    ctx.lineWidth = Math.max(1.2, baseSize * 0.04);
                    ctx.strokeText(item.text, x, y);
                }
                ctx.fillStyle = colors.unlitFill;
                ctx.globalAlpha = 0.72;
                ctx.fillText(item.text, x, y);
                continue;
            }

            // Lit or actively firing gas-discharge neon tube (additive outer bloom + core tube)
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const tubeCol = r % 2 === 0 ? colors.primaryTube : colors.secondaryTube;
            const bloomAlpha = activeWindow
                ? 0.45 + 0.45 * clamp01(pulse + 0.35)
                : 0.24 + glowScale * 0.22;

            // Outer glow pass (fast 2-pass vector bloom, avoids slow CSS filter blur)
            ctx.strokeStyle = tubeCol;
            ctx.globalAlpha = bloomAlpha * glowScale;
            ctx.lineWidth = Math.max(4, baseSize * (activeWindow ? 0.16 : 0.1));
            ctx.strokeText(item.text, x, y);

            if (tuning.tubeOutline) {
                ctx.strokeStyle = tubeCol;
                ctx.globalAlpha = activeWindow ? 0.96 : 0.82;
                ctx.lineWidth = Math.max(2, baseSize * 0.055);
                ctx.strokeText(item.text, x, y);
            }

            ctx.fillStyle = colors.coreWhite;
            ctx.globalAlpha = activeWindow ? 0.98 : 0.88;
            ctx.fillText(item.text, x, y);
            ctx.restore();
        }
    }
    ctx.restore();

    // Upcoming next lyric line preview softly tinted below
    if (!isPreviewMode && nextLine?.line.fullText) {
        const nextSize = Math.max(15, Math.round(baseSize * 0.44));
        ctx.save();
        ctx.font = `600 ${nextSize}px ${fontFamily}`;
        ctx.textAlign = 'center';
        ctx.fillStyle = colors.mutedHud;
        ctx.globalAlpha = 0.56;
        ctx.fillText(nextLine.line.fullText, width * 0.5, centerY + totalHeight * 0.5 + baseSize * 0.88, width * 0.86);
        ctx.restore();
    }
};
