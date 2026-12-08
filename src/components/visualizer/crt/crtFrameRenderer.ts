import type { AudioBands, Line, Theme, Word } from '../../../types';
import { resolveThemeFontStack, resolveThemeFontWeight } from '../../../utils/fontStacks';
import { getLineRenderHints } from '../../../utils/lyrics/renderHints';
import { segmentGraphemes } from '../graphemeSegmenter';
import type { CrtResolvedColors } from './crtPalette';
import type { CrtTuning } from './types';

// src/components/visualizer/crt/crtFrameRenderer.ts
// Paints the high-resolution phosphor screen buffer: kinetic word choreography, broadcast HUD, and graticule.

export interface CrtPreparedLine {
    line: Line;
    tokens: CrtWordToken[];
}

interface CrtWordToken {
    text: string;
    word: Word | null;
    startTime: number;
    endTime: number;
}

interface MeasuredRowItem {
    text: string;
    token: CrtWordToken;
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
const ROW_LAYOUT_CACHE = new WeakMap<CrtPreparedLine, { key: string; rows: MeasuredRow[] }>();
let bgCacheCanvas: HTMLCanvasElement | null = null;
let bgCacheKey = '';

const drawCachedBackdrop = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    colors: CrtResolvedColors,
    isPreviewMode: boolean,
) => {
    const key = `${Math.round(width)}x${Math.round(height)}|${colors.screenBg}|${colors.gridLine}|${isPreviewMode ? 1 : 0}`;
    if (typeof document !== 'undefined') {
        if (!bgCacheCanvas) bgCacheCanvas = document.createElement('canvas');
        if (bgCacheKey !== key || bgCacheCanvas.width !== Math.max(1, Math.round(width)) || bgCacheCanvas.height !== Math.max(1, Math.round(height))) {
            bgCacheCanvas.width = Math.max(1, Math.round(width));
            bgCacheCanvas.height = Math.max(1, Math.round(height));
            const bctx = bgCacheCanvas.getContext('2d');
            if (bctx) {
                bctx.fillStyle = colors.screenBg;
                bctx.fillRect(0, 0, width, height);

                const grad = bctx.createRadialGradient(width * 0.5, height * 0.48, 12, width * 0.5, height * 0.5, Math.max(width, height) * 0.65);
                grad.addColorStop(0, colors.gridLine);
                grad.addColorStop(1, 'rgba(0,0,0,0)');
                bctx.fillStyle = grad;
                bctx.fillRect(0, 0, width, height);

                if (!isPreviewMode) {
                    bctx.strokeStyle = colors.gridLine;
                    bctx.lineWidth = 1;
                    bctx.beginPath();
                    bctx.moveTo(width * 0.5, height * 0.14);
                    bctx.lineTo(width * 0.5, height * 0.18);
                    bctx.moveTo(width * 0.5, height * 0.82);
                    bctx.lineTo(width * 0.5, height * 0.86);
                    bctx.stroke();
                }
            }
            bgCacheKey = key;
        }
        ctx.drawImage(bgCacheCanvas, 0, 0, width, height);
        return;
    }

    ctx.fillStyle = colors.screenBg;
    ctx.fillRect(0, 0, width, height);
};

export interface CrtFrameInput {
    ctx: CanvasRenderingContext2D;
    width: number;
    height: number;
    timeSec: number;
    audioPower: number;
    audioBands: AudioBands;
    theme: Theme;
    colors: CrtResolvedColors;
    tuning: CrtTuning;
    activeLine: CrtPreparedLine | null;
    recentCompletedLine: CrtPreparedLine | null;
    upcomingLine: CrtPreparedLine | null;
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

const AFTERGLOW_DECAY_SEC = 0.42;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

const formatSmpte = (seconds: number): string => {
    const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
    const mins = Math.floor(safe / 60);
    const secs = Math.floor(safe % 60);
    const frames = Math.floor((safe % 1) * 30);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}:${String(frames).padStart(2, '0')}`;
};

/** Converts a unified Line into timed tokens driven directly by Line.words. */
export const prepareCrtLine = (line: Line | null | undefined): CrtPreparedLine | null => {
    if (!line) return null;
    if (line.words && line.words.length > 0) {
        const tokens: CrtWordToken[] = line.words.map(word => ({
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
    const tokens: CrtWordToken[] = parts.map((text, idx) => ({
        text,
        word: null,
        startTime: start + idx * step,
        endTime: start + (idx + 1) * step,
    }));
    return { line, tokens };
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
    prepared: CrtPreparedLine,
    cacheKey: string,
    maxWidth: number,
): MeasuredRow[] => {
    const cached = ROW_LAYOUT_CACHE.get(prepared);
    if (cached && cached.key === cacheKey) return cached.rows;

    const { tokens } = prepared;

    const rows: MeasuredRow[] = [];
    let currentItems: MeasuredRowItem[] = [];
    let currentWidth = 0;

    const pushMeasuredPiece = (token: CrtWordToken, rawPiece: string, withSpace: boolean) => {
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
            // Split oversized tokens cleanly by grapheme cluster so long tokens never break Indic ligatures.
            const chars = segmentGraphemes(rawText);
            for (let cIdx = 0; cIdx < chars.length; cIdx += 1) {
                const charNeedSpace = cIdx === 0 && withSpace;
                pushMeasuredPiece(token, chars[cIdx], charNeedSpace);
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

const drawBroadcastHud = (input: CrtFrameInput) => {
    const { ctx, width, height, timeSec, audioPower, audioBands, colors, songTitle, songArtist, staticMode, reducedMotion } = input;
    const marginX = Math.max(24, width * 0.055);
    const marginY = Math.max(20, height * 0.06);
    const hudSize = Math.max(11, Math.min(16, width * 0.0135));
    const smallSize = Math.max(10, Math.min(13, width * 0.0105));

    ctx.save();
    ctx.font = `700 ${hudSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    ctx.textBaseline = 'middle';

    // Calibration corner reticles
    const arm = Math.min(22, width * 0.025);
    ctx.strokeStyle = colors.gridLine;
    ctx.lineWidth = 1.5;
    const corners: [number, number, number, number][] = [
        [marginX - 8, marginY - 8, 1, 1],
        [width - marginX + 8, marginY - 8, -1, 1],
        [marginX - 8, height - marginY + 8, 1, -1],
        [width - marginX + 8, height - marginY + 8, -1, -1],
    ];
    for (const [cx, cy, sx, sy] of corners) {
        ctx.beginPath();
        ctx.moveTo(cx + sx * arm, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + sy * arm);
        ctx.stroke();
    }

    // Top-left REC + timecode
    const recVisible = staticMode || reducedMotion || Math.floor(timeSec * 2) % 2 === 0;
    if (recVisible) {
        ctx.fillStyle = colors.hudRec;
        ctx.beginPath();
        ctx.arc(marginX + 6, marginY + 8, 4.5, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.fillStyle = colors.hudAccent;
    ctx.textAlign = 'left';
    const compactTopBar = width < 420;
    const recLabel = compactTopBar ? `REC ${formatSmpte(timeSec)}` : `REC  CH-04  ${formatSmpte(timeSec)}`;
    ctx.fillText(recLabel, marginX + 18, marginY + 8, Math.max(80, width * 0.45));

    // Top-right Audio dB bar meter
    const normalizedPower = clamp01(audioPower > 1 ? audioPower / 255 : audioPower);
    const rawBass = audioBands.bass?.get();
    const bassLevel = rawBass === undefined ? normalizedPower : clamp01(rawBass > 1 ? rawBass / 255 : rawBass);
    const level = clamp01(normalizedPower * 0.72 + bassLevel * 0.28);
    const dbValue = Math.round(-48 + level * 48);
    const meterSegments = compactTopBar ? 8 : 12;
    const segW = Math.max(4, Math.min(7, width * 0.0055));
    const segGap = 3;
    const meterW = meterSegments * (segW + segGap);
    const meterX = width - marginX - meterW;

    if (!compactTopBar) {
        ctx.font = `600 ${smallSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
        ctx.fillStyle = colors.hudMuted;
        ctx.textAlign = 'right';
        ctx.fillText(`AUD ${dbValue >= 0 ? '0' : dbValue}dB`, meterX - 10, marginY + 8);
    }

    for (let i = 0; i < meterSegments; i += 1) {
        const threshold = (i + 1) / meterSegments;
        const lit = level >= threshold - 0.04;
        ctx.fillStyle = lit
            ? (i >= meterSegments - 2 ? colors.hudRec : colors.hudAccent)
            : colors.gridLine;
        const sx = meterX + i * (segW + segGap);
        ctx.fillRect(sx, marginY + 2, segW, 12);
    }

    // Bottom-left track lower-third
    if (songTitle || songArtist) {
        ctx.textAlign = 'left';
        ctx.font = `600 ${smallSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
        ctx.fillStyle = colors.hudMuted;
        const meta = songArtist ? `${songTitle} // ${songArtist}` : songTitle;
        ctx.fillText(meta.slice(0, 64).toUpperCase(), marginX, height - marginY - 4, Math.max(40, width - marginX * 2));
    }

    ctx.restore();
};

/** Draws one full phosphor frame into the CRT offscreen 2D canvas. */
export const drawCrtContentFrame = (input: CrtFrameInput): void => {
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
        drawCachedBackdrop(ctx, width, height, colors, isPreviewMode);
    }

    if (showText) {
        const fontFamily = resolveThemeFontStack(theme);
        const baseWeight = resolveThemeFontWeight(theme, 700);
        const safeScale = isPreviewMode ? 0.95 : lyricsFontScale;
        const fontSize = Math.max(20, Math.min(82, width * 0.048 * safeScale));
        const lineHeight = fontSize * 1.24;
        const maxTextWidth = width * (isPreviewMode ? 0.84 : 0.78);
        const centerX = width * 0.5;
        const centerY = height * (isPreviewMode ? 0.5 : 0.47);

        const targetLine = activeLine ?? recentCompletedLine;

        if (!targetLine) {
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = `${baseWeight} ${Math.round(fontSize * 0.58)}px ${fontFamily}`;
            ctx.fillStyle = colors.phosphorGhost;
            ctx.fillText(waitingLabel, centerX, centerY, maxTextWidth);
        } else {
            const hints = getLineRenderHints(targetLine.line);
            const isLineActive = Boolean(activeLine);
            const instantEnter = staticMode || reducedMotion || hints?.lineTransitionMode === 'none';
            const rawDuration = hints?.rawDuration ?? Math.max(0.1, targetLine.line.endTime - targetLine.line.startTime);
            const enterProgress = instantEnter
                ? 1
                : clamp01((timeSec - targetLine.line.startTime) / Math.max(0.08, Math.min(0.22, rawDuration * 0.3)));
            const enterOffsetY = (1 - enterProgress) * 14;

            const fontSpec = `${baseWeight} ${fontSize}px ${fontFamily}`;
            ctx.font = fontSpec;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';

            const fontStatus = typeof document !== 'undefined' && document.fonts ? document.fonts.status : 'loaded';
            const wrapKey = `${fontSpec}|${Math.round(maxTextWidth)}|${fontStatus}`;
            const rows = getWrappedRows(ctx, targetLine, wrapKey, maxTextWidth);
            const blockHeight = rows.length * lineHeight;
            const startY = centerY - blockHeight * 0.5 + lineHeight * 0.5 + enterOffsetY;

            // Render active or recently completed line word by word
            for (let r = 0; r < rows.length; r += 1) {
                const row = rows[r];
                const y = startY + r * lineHeight;
                const isLastRow = r === rows.length - 1;
                for (let c = 0; c < row.items.length; c += 1) {
                    const { text, token, coreWidth, coreOffsetX, x } = row.items[c];
                    const wordX = centerX + x;
                    const isLastItem = isLastRow && c === row.items.length - 1;
                    const isWordActive = isLineActive
                        && timeSec >= token.startTime
                        && (isLastItem ? timeSec <= token.endTime : timeSec < token.endTime);
                    const isWordPassed = !isLineActive || (isLastItem ? timeSec > token.endTime : timeSec >= token.endTime);

                    let scale = 1;
                    let fill = colors.phosphorGhost;
                    let glowAlpha = 0;

                    if (isWordActive) {
                        const wordDur = Math.max(0.06, token.endTime - token.startTime);
                        const localP = clamp01((timeSec - token.startTime) / wordDur);
                        const snap = staticMode || reducedMotion ? 1 : 1 + Math.sin(Math.min(1, localP * 3.2) * Math.PI) * 0.08;
                        scale = snap;
                        fill = colors.phosphorBright;
                        glowAlpha = 1;
                    } else if (isWordPassed) {
                        const sinceEnd = Math.max(0, timeSec - token.endTime);
                        const afterglow = staticMode || reducedMotion ? 0 : Math.max(0, 1 - sinceEnd / AFTERGLOW_DECAY_SEC);
                        fill = afterglow > 0.2 ? colors.phosphorTrail : colors.phosphorPrimary;
                        glowAlpha = 0.32 + afterglow * 0.55;
                    }

                    ctx.save();
                    ctx.translate(wordX, y);
                    if (scale !== 1) ctx.scale(scale, scale);
                    if (glowAlpha > 0) {
                        // Layered translucent stroke phosphor halo avoids slow CPU shadowBlur passes.
                        ctx.globalAlpha = 0.28 * glowAlpha;
                        ctx.lineJoin = 'round';
                        ctx.lineWidth = isWordActive ? 6 : 4;
                        ctx.strokeStyle = colors.phosphorGlow;
                        ctx.strokeText(text, 0, 0);
                        ctx.globalAlpha = 1;
                    }
                    ctx.fillStyle = fill;
                    ctx.fillText(text, 0, 0);

                    // Broadcast lock-in underline bar beneath currently sung word (excluding leading join space)
                    if (isWordActive && !isPreviewMode) {
                        const wordDur = Math.max(0.06, token.endTime - token.startTime);
                        const sweep = clamp01((timeSec - token.startTime) / wordDur);
                        const barW = Math.max(10, coreWidth * 0.92);
                        ctx.fillStyle = colors.hudAccent;
                        ctx.fillRect(coreOffsetX - barW * 0.5, fontSize * 0.52, barW * sweep, Math.max(2, fontSize * 0.065));
                    }
                    ctx.restore();
                }
            }
        }
    }

    if (tuning.showBroadcastHud && !isPreviewMode) {
        drawBroadcastHud(input);
    }

    ctx.restore();
};
