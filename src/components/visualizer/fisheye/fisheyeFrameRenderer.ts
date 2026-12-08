import type { AudioBands, Line, Theme, Word } from '../../../types';
import { resolveThemeFontStack, resolveThemeFontWeight } from '../../../utils/fontStacks';
import { getLineRenderHints } from '../../../utils/lyrics/renderHints';
import { segmentGraphemes } from '../graphemeSegmenter';
import type { FisheyeResolvedColors } from './fisheyePalette';
import type { FisheyeTuning } from './types';

// src/components/visualizer/fisheye/fisheyeFrameRenderer.ts
// Draws Fisheye TV kinetic motion graphics, stereo VU spectrum arc, channel bumper, and word choreography.

export interface FisheyePreparedLine {
    line: Line;
    tokens: FisheyeWordToken[];
}

interface FisheyeWordToken {
    text: string;
    word: Word | null;
    startTime: number;
    endTime: number;
}

interface MeasuredRowItem {
    text: string;
    token: FisheyeWordToken;
    width: number;
    coreWidth: number;
    coreOffsetX: number;
    x: number;
}

interface MeasuredRow {
    items: MeasuredRowItem[];
    width: number;
}

const CJK_CHAR_RE = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
const CLOSING_PUNCT_RE = /^[,.;:!?\])}'"\u3001\u3002\uff01\uff1f\uff0c\uff1b\uff1a]/;
const OPENING_SPACELESS_RE = /[(\[{'"\s]$/;
const ROW_LAYOUT_CACHE = new WeakMap<FisheyePreparedLine, { key: string; rows: MeasuredRow[] }>();

let cachedBackdropCanvas: HTMLCanvasElement | null = null;
let cachedBackdropKey = '';

export interface FisheyeFrameInput {
    ctx: CanvasRenderingContext2D;
    width: number;
    height: number;
    timeSec: number;
    audioPower: number;
    audioBands: AudioBands;
    theme: Theme;
    colors: FisheyeResolvedColors;
    tuning: FisheyeTuning;
    activeLine: FisheyePreparedLine | null;
    recentCompletedLine: FisheyePreparedLine | null;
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

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

const backOut = (t: number): number => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

/** Converts a Line into timed tokens driven directly by Line.words. */
export const prepareFisheyeLine = (line: Line | null | undefined): FisheyePreparedLine | null => {
    if (!line) return null;
    if (line.words && line.words.length > 0) {
        const tokens: FisheyeWordToken[] = line.words.map(word => ({
            text: word.text,
            word,
            startTime: word.startTime,
            endTime: Math.max(word.startTime + 0.04, word.endTime),
        }));
        return { line, tokens };
    }
    const trimmed = line.fullText.trim();
    if (!trimmed) return { line, tokens: [] };
    const start = line.startTime;
    const end = Math.max(start + 0.25, line.endTime);
    const segments = trimmed.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]|[^\s\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]+|\s+/g) ?? [trimmed];
    const parts = segments.filter(part => part.trim().length > 0);
    if (parts.length === 0) return { line, tokens: [] };
    const step = (end - start) / parts.length;
    return {
        line,
        tokens: parts.map((text, idx) => ({
            text,
            word: null,
            startTime: start + idx * step,
            endTime: start + (idx + 1) * step,
        })),
    };
};

const shouldInsertJoinSpace = (prevText: string, nextText: string): boolean => {
    if (!prevText || OPENING_SPACELESS_RE.test(prevText)) return false;
    if (/^\s/.test(nextText) || CLOSING_PUNCT_RE.test(nextText)) return false;
    const prevLast = prevText[prevText.length - 1];
    const nextFirst = nextText[0];
    if (CJK_CHAR_RE.test(prevLast) && CJK_CHAR_RE.test(nextFirst)) return false;
    return true;
};

const getWrappedRows = (
    ctx: CanvasRenderingContext2D,
    prepared: FisheyePreparedLine,
    cacheKey: string,
    maxWidth: number,
): MeasuredRow[] => {
    const cached = ROW_LAYOUT_CACHE.get(prepared);
    if (cached && cached.key === cacheKey) return cached.rows;

    const { tokens } = prepared;

    const rows: MeasuredRow[] = [];
    let currentItems: MeasuredRowItem[] = [];
    let currentWidth = 0;

    const pushMeasuredPiece = (token: FisheyeWordToken, rawPiece: string, withSpace: boolean) => {
        const lead = withSpace ? ' ' : '';
        const drawText = `${lead}${rawPiece}`;
        const totalW = ctx.measureText(drawText).width;
        const coreW = withSpace ? ctx.measureText(rawPiece).width : totalW;
        const leadW = totalW - coreW;
        if (currentItems.length > 0 && currentWidth + totalW > maxWidth) {
            rows.push({ items: currentItems, width: currentWidth });
            const stripped = rawPiece.replace(/^\s+/, '');
            const strippedW = ctx.measureText(stripped).width;
            currentItems = [{ token, text: stripped, width: strippedW, coreWidth: strippedW, coreOffsetX: 0, x: 0 }];
            currentWidth = strippedW;
        } else {
            currentItems.push({
                token,
                text: drawText,
                width: totalW,
                coreWidth: coreW,
                coreOffsetX: leadW * 0.5,
                x: currentWidth,
            });
            currentWidth += totalW;
        }
    };

    for (let i = 0; i < tokens.length; i += 1) {
        const token = tokens[i];
        const rawText = token.text;
        const prevText = currentItems.length > 0 ? currentItems[currentItems.length - 1].text : '';
        const withSpace = currentItems.length > 0 && shouldInsertJoinSpace(prevText, rawText);
        const fullMeasured = ctx.measureText(withSpace ? ` ${rawText}` : rawText).width;
        if (fullMeasured > maxWidth && rawText.length > 1) {
            const chars = segmentGraphemes(rawText);
            for (let cIdx = 0; cIdx < chars.length; cIdx += 1) {
                pushMeasuredPiece(token, chars[cIdx], cIdx === 0 && withSpace);
            }
        } else {
            pushMeasuredPiece(token, rawText, withSpace);
        }
    }
    if (currentItems.length > 0) {
        rows.push({ items: currentItems, width: currentWidth });
    }
    for (const row of rows) {
        let cursor = -row.width / 2;
        for (const item of row.items) {
            item.x = cursor + item.width / 2;
            cursor += item.width;
        }
    }
    ROW_LAYOUT_CACHE.set(prepared, { key: cacheKey, rows });
    return rows;
};

const drawCachedStudioBackdrop = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    colors: FisheyeResolvedColors,
) => {
    const key = `${Math.round(width)}x${Math.round(height)}|${colors.screenBg}|${colors.glowCenter}`;
    if (typeof document !== 'undefined') {
        if (!cachedBackdropCanvas) cachedBackdropCanvas = document.createElement('canvas');
        if (cachedBackdropKey !== key || cachedBackdropCanvas.width !== Math.max(1, Math.round(width)) || cachedBackdropCanvas.height !== Math.max(1, Math.round(height))) {
            cachedBackdropCanvas.width = Math.max(1, Math.round(width));
            cachedBackdropCanvas.height = Math.max(1, Math.round(height));
            const bctx = cachedBackdropCanvas.getContext('2d');
            if (bctx) {
                bctx.fillStyle = colors.screenBg;
                bctx.fillRect(0, 0, width, height);
                const rad = bctx.createRadialGradient(
                    width * 0.5,
                    height * 0.48,
                    12,
                    width * 0.5,
                    height * 0.5,
                    Math.max(width, height) * 0.65,
                );
                rad.addColorStop(0, colors.glowCenter);
                rad.addColorStop(1, 'rgba(0,0,0,0)');
                bctx.fillStyle = rad;
                bctx.fillRect(0, 0, width, height);
            }
            cachedBackdropKey = key;
        }
        ctx.drawImage(cachedBackdropCanvas, 0, 0, width, height);
        return;
    }
    ctx.fillStyle = colors.screenBg;
    ctx.fillRect(0, 0, width, height);
};

const drawMotionGraphicsAndHud = (input: FisheyeFrameInput) => {
    const {
        ctx,
        width,
        height,
        timeSec,
        audioPower,
        audioBands,
        colors,
        tuning,
        songTitle,
        songArtist,
        staticMode,
        reducedMotion,
    } = input;

    const normPower = clamp01(audioPower > 1 ? audioPower / 255 : audioPower);
    const rawBass = audioBands.bass?.get();
    const bassNorm = rawBass === undefined ? normPower : clamp01(rawBass > 1 ? rawBass / 255 : rawBass);
    const motion = staticMode || reducedMotion ? 0 : tuning.motionBounce;

    // 1. Concentric orbital motion-graphics reticle behind words
    const cx = width * 0.5;
    const cy = height * 0.48;
    const baseRadius = Math.min(width, height) * (0.28 + bassNorm * 0.045 * motion);
    ctx.save();
    ctx.strokeStyle = colors.gridLine;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2);
    ctx.stroke();

    if (motion > 0) {
        const spin = timeSec * 0.55;
        ctx.strokeStyle = colors.accentMain;
        ctx.globalAlpha = 0.22 + normPower * 0.25;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, baseRadius + 10, spin, spin + Math.PI * 0.45);
        ctx.stroke();
        ctx.strokeStyle = colors.accentAlt;
        ctx.beginPath();
        ctx.arc(cx, cy, baseRadius + 10, spin + Math.PI, spin + Math.PI * 1.45);
        ctx.stroke();
    }
    ctx.restore();

    if (!tuning.showChannelHud) return;

    // 2. Curved Bottom Spectrum Bars synced to live audio bands
    const marginX = Math.max(24, width * 0.07);
    const marginY = Math.max(22, height * 0.065);
    const spectrum = audioBands.spectrum?.get();
    const barCount = width < 480 ? 18 : 28;
    const bandW = Math.min(width * 0.72, 420);
    const stepX = bandW / barCount;
    const barBaseY = height - marginY - 12;

    ctx.save();
    for (let i = 0; i < barCount; i += 1) {
        const ratio = i / Math.max(1, barCount - 1);
        const arcOffset = Math.sin(ratio * Math.PI) * 8;
        let amp = normPower;
        if (spectrum && spectrum.length > 0) {
            const idx = Math.min(spectrum.length - 1, Math.floor(ratio * (spectrum.length - 1)));
            amp = clamp01(spectrum[idx] / 255);
        } else {
            amp = clamp01(0.18 + normPower * 0.55 + Math.sin(timeSec * 4.2 + i * 0.55) * 0.22 * motion);
        }
        const h = 4 + amp * (18 + 14 * Math.min(1.5, motion));
        const bx = cx - bandW * 0.5 + i * stepX;
        ctx.fillStyle = i % 3 === 0 ? colors.accentAlt : colors.accentMain;
        ctx.globalAlpha = 0.42 + amp * 0.48;
        ctx.fillRect(bx, barBaseY - h - arcOffset, Math.max(2.5, stepX * 0.58), h);
    }

    // 3. Broadcast Channel Badge & Stereo Readout
    const hudSize = Math.max(11, Math.min(15, width * 0.0135));
    ctx.globalAlpha = 0.92;
    ctx.font = `800 ${hudSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = colors.accentMain;
    ctx.fillRect(marginX, marginY - 5, 8, 10);
    ctx.fillText('CH-07  FISHEYE TV', marginX + 16, marginY);

    ctx.textAlign = 'right';
    ctx.fillStyle = colors.accentAlt;
    ctx.fillText('STEREO HI-FI', width - marginX, marginY);

    if (songTitle || songArtist) {
        ctx.textAlign = 'center';
        ctx.font = `600 ${Math.max(10, hudSize - 1)}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
        ctx.fillStyle = colors.hudMuted;
        const meta = songArtist ? `${songTitle} — ${songArtist}` : songTitle;
        ctx.fillText(meta.slice(0, 62).toUpperCase(), cx, marginY + 22, Math.max(80, width - marginX * 2));
    }
    ctx.restore();
};

/** Renders one Fisheye TV motion-graphics frame into the offscreen 2D canvas. */
export const drawFisheyeContentFrame = (input: FisheyeFrameInput): void => {
    const {
        ctx,
        width,
        height,
        timeSec,
        colors,
        tuning,
        theme,
        activeLine,
        recentCompletedLine,
        lyricsFontScale,
        showText,
        isPreviewMode,
        seeThrough,
        staticMode,
        reducedMotion,
        waitingLabel,
    } = input;

    ctx.save();
    ctx.clearRect(0, 0, width, height);

    if (!seeThrough) {
        drawCachedStudioBackdrop(ctx, width, height, colors);
    }

    if (!isPreviewMode) {
        drawMotionGraphicsAndHud(input);
    }

    if (showText) {
        const fontFamily = resolveThemeFontStack(theme);
        const baseWeight = resolveThemeFontWeight(theme, 700);
        const safeScale = isPreviewMode ? 0.95 : lyricsFontScale;
        const fontSize = Math.max(20, Math.min(82, width * 0.05 * safeScale));
        const lineHeight = fontSize * 1.24;
        const maxTextWidth = width * (isPreviewMode ? 0.82 : 0.74);
        const centerX = width * 0.5;
        const centerY = height * (isPreviewMode ? 0.5 : 0.47);
        const targetLine = activeLine ?? recentCompletedLine;

        if (!targetLine) {
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = `${baseWeight} ${Math.round(fontSize * 0.56)}px ${fontFamily}`;
            ctx.fillStyle = colors.wordGhost;
            ctx.fillText(waitingLabel, centerX, centerY, maxTextWidth);
        } else {
            const hints = getLineRenderHints(targetLine.line);
            const isLineActive = Boolean(activeLine);
            const instant = staticMode || reducedMotion || hints?.lineTransitionMode === 'none';
            const rawDur = hints?.rawDuration ?? Math.max(0.1, targetLine.line.endTime - targetLine.line.startTime);
            const enterT = instant ? 1 : clamp01((timeSec - targetLine.line.startTime) / Math.max(0.09, Math.min(0.28, rawDur * 0.35)));
            const popScale = instant ? 1 : 0.88 + 0.12 * backOut(enterT);
            const enterOffsetY = instant ? 0 : (1 - enterT) * 18 * Math.min(1.5, tuning.motionBounce);

            const fontSpec = `${baseWeight} ${fontSize}px ${fontFamily}`;
            ctx.font = fontSpec;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';

            const fontStatus = typeof document !== 'undefined' && document.fonts ? document.fonts.status : 'loaded';
            const wrapKey = `${fontSpec}|${Math.round(maxTextWidth)}|${fontStatus}`;
            const rows = getWrappedRows(ctx, targetLine, wrapKey, maxTextWidth);
            const blockHeight = rows.length * lineHeight;
            const startY = centerY - blockHeight * 0.5 + lineHeight * 0.5 + enterOffsetY;

            for (let r = 0; r < rows.length; r += 1) {
                const row = rows[r];
                const y = startY + r * lineHeight;
                const isLastRow = r === rows.length - 1;
                for (let c = 0; c < row.items.length; c += 1) {
                    const { text, token, coreWidth, coreOffsetX, x } = row.items[c];
                    const wordX = centerX + (x * popScale);
                    const isLastItem = isLastRow && c === row.items.length - 1;
                    const isWordActive = isLineActive
                        && timeSec >= token.startTime
                        && (isLastItem ? timeSec <= token.endTime : timeSec < token.endTime);
                    const isWordPassed = !isLineActive || (isLastItem ? timeSec > token.endTime : timeSec >= token.endTime);

                    let wordScale = popScale;
                    let fill = colors.wordGhost;
                    let glowAlpha = 0;
                    let liftY = 0;

                    if (isWordActive) {
                        const wordDur = Math.max(0.06, token.endTime - token.startTime);
                        const p = clamp01((timeSec - token.startTime) / wordDur);
                        const punch = instant ? 1 : 1 + Math.sin(Math.min(1, p * 2.8) * Math.PI) * 0.12 * Math.min(1.5, tuning.motionBounce);
                        wordScale *= punch;
                        liftY = instant ? 0 : -Math.sin(Math.min(1, p * 2.8) * Math.PI) * 4 * tuning.motionBounce;
                        fill = colors.wordBright;
                        glowAlpha = 1;
                    } else if (isWordPassed) {
                        const sinceEnd = Math.max(0, timeSec - token.endTime);
                        const trail = instant ? 0 : Math.max(0, 1 - sinceEnd / 0.45);
                        fill = trail > 0.25 ? colors.wordTrail : colors.wordPrimary;
                        glowAlpha = 0.28 + trail * 0.55;
                    }

                    ctx.save();
                    ctx.translate(wordX, y + liftY);
                    if (wordScale !== 1) ctx.scale(wordScale, wordScale);
                    if (glowAlpha > 0) {
                        ctx.globalAlpha = 0.26 * glowAlpha;
                        ctx.lineJoin = 'round';
                        ctx.lineWidth = isWordActive ? 6 : 3.5;
                        ctx.strokeStyle = colors.wordGlow;
                        ctx.strokeText(text, 0, 0);
                        ctx.globalAlpha = 1;
                    }
                    ctx.fillStyle = fill;
                    ctx.fillText(text, 0, 0);

                    if (isWordActive && !isPreviewMode) {
                        const wordDur = Math.max(0.06, token.endTime - token.startTime);
                        const sweep = clamp01((timeSec - token.startTime) / wordDur);
                        const barW = Math.max(10, coreWidth * 0.92);
                        ctx.fillStyle = colors.accentMain;
                        ctx.fillRect(coreOffsetX - barW * 0.5, fontSize * 0.52, barW * sweep, Math.max(2.5, fontSize * 0.065));
                    }
                    ctx.restore();
                }
            }
        }
    }

    ctx.restore();
};
