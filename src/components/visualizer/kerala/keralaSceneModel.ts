import type { Line, Word } from '../../../types';
import { splitLyricGraphemes } from '../../../utils/lyrics/graphemeTiming';
import type { KeralaResolvedColors } from './keralaPalette';

// src/components/visualizer/kerala/keralaSceneModel.ts
// Closed-form Munnar misty valley kinematics: deterministic Neelakurinji blossom & firefly bursts,
// drifting mountain cloud wisps, ridge elevation curves, audio normalization, and Malayalam/CJK grapheme prep.

export type KeralaBloomKind = 'kurinji' | 'firefly' | 'dewdrop';

export interface KeralaMoteSpec {
    vxNorm: number;
    vyNorm: number;
    drag: number;
    driftYNorm: number;
    life: number;
    size: number;
    colorIndex: number;
    twinkle: number;
}

export interface KeralaBloomEvent {
    id: string;
    at: number;
    riseAt: number;
    sx: number;
    sy: number;
    kind: KeralaBloomKind;
    motes: KeralaMoteSpec[];
    duration: number;
}

export interface KeralaMistWisp {
    id: string;
    baseX: number;
    baseY: number;
    widthFrac: number;
    heightFrac: number;
    speed: number;
    alpha: number;
}

export interface KeralaPetalPlan {
    id: string;
    baseX: number;
    phase: number;
    speed: number;
    swayAmp: number;
    size: number;
    colorIndex: number;
    spinSpeed: number;
}

export interface KeralaPreparedToken {
    text: string;
    spaceBefore?: boolean;
    startTime: number;
    endTime: number;
}

export interface KeralaPreparedLine {
    line: Line;
    tokens: KeralaPreparedToken[];
}

export interface KeralaMunnarProgram {
    seed: string;
    duration: number;
    blooms: KeralaBloomEvent[];
    mists: KeralaMistWisp[];
    petals: KeralaPetalPlan[];
}

const RISE_LEAD_SEC = 0.55;
const DEFAULT_PROGRAM_DURATION = 240;
const GOLDEN_ANGLE = 2.399963229728653;
const CJK_CHAR_RE = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
const OPENING_SPACELESS_RE = /[(\[{\u201c\u2018\u300c\u300e\u300a\u3008\uff08\u3010]$/;
const CLOSING_PUNCT_RE = /^[,.!?;:)\]}\u201d\u2019\u300d\u300f\u300b\u3009\uff09\u3011\u3002\uff0c\uff1f\uff01\uff1b\uff1a\u3001]/;

const shouldInsertJoinSpace = (prevText: string, nextText: string): boolean => {
    if (!prevText || OPENING_SPACELESS_RE.test(prevText)) return false;
    if (/^\s/.test(nextText) || CLOSING_PUNCT_RE.test(nextText)) return false;
    const prevLast = prevText[prevText.length - 1] ?? '';
    const nextFirst = nextText[0] ?? '';
    if (CJK_CHAR_RE.test(prevLast) && CJK_CHAR_RE.test(nextFirst)) return false;
    return true;
};

/** Deterministic FNV-1a + xorshift PRNG so seeking or scrubbing always produces identical mountain frames. */
export const createKeralaRng = (seed: string): (() => number) => {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < seed.length; i++) {
        h ^= seed.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
    }
    let state = (h || 0x9e3779b9) >>> 0;
    return () => {
        state ^= state << 13;
        state ^= state >>> 17;
        state ^= state << 5;
        return (state >>> 0) / 0x100000000;
    };
};

/** Normalizes both 0..1 synthetic signals and 0..255 byte-scale live audio levels into 0..1. */
export const normalizeKeralaAudio = (value: number, assumeByteScale = false): number => {
    if (!Number.isFinite(value)) return 0;
    const scaled = assumeByteScale || value > 1 ? value / 255 : value;
    return scaled <= 0 ? 0 : scaled >= 1 ? 1 : scaled;
};

const BLOOM_KINDS: KeralaBloomKind[] = ['kurinji', 'firefly', 'dewdrop'];

const buildMotes = (kind: KeralaBloomKind, rng: () => number): { motes: KeralaMoteSpec[]; duration: number } => {
    const count = kind === 'kurinji' ? 38 : 28;
    const motes: KeralaMoteSpec[] = [];
    let maxLife = 1.6;

    for (let i = 0; i < count; i++) {
        let angle = i * GOLDEN_ANGLE + (rng() - 0.5) * 0.25;
        let speed = 0.1 + rng() * 0.18;
        let drag = 1.6 + rng() * 0.7;
        // Fireflies float slowly upward into mountain mist; dewdrops drift gently downward
        let driftYNorm = kind === 'firefly' ? -0.045 : kind === 'dewdrop' ? 0.08 : -0.02;
        let life = 1.7 + rng() * 0.9;

        if (kind === 'kurinji') {
            // Soft 6-petal mountain blossom halo ring
            const petalIdx = i % 6;
            angle = (petalIdx / 6) * Math.PI * 2 + Math.floor(i / 6) * 0.14;
            speed = i % 2 === 0 ? 0.18 : 0.11;
            drag = 2.0;
            life = 1.85 + rng() * 0.45;
        }

        maxLife = Math.max(maxLife, life);
        motes.push({
            vxNorm: Math.cos(angle) * speed,
            vyNorm: Math.sin(angle) * speed,
            drag,
            driftYNorm,
            life,
            size: kind === 'firefly' ? 6.5 + rng() * 5 : 7 + rng() * 4.5,
            colorIndex: i % 5,
            twinkle: 0.4 + rng() * 0.8,
        });
    }
    return { motes, duration: maxLife };
};

/**
 * Compiles a deterministic Munnar mountain-valley show from lyrics and seed:
 * drifting cloud wisps, blooming Neelakurinji rings, fireflies, and falling tea-leaf pollen.
 */
export const compileKeralaMunnarShow = (lines: readonly Line[], seed: string): KeralaMunnarProgram => {
    const safeSeed = seed || 'kerala-munnar';
    const lastLineEnd = lines.length > 0 ? lines[lines.length - 1]!.endTime : 0;
    const duration = Math.max(DEFAULT_PROGRAM_DURATION, lastLineEnd + 16);
    const rng = createKeralaRng(`${safeSeed}:munnar-show`);

    const triggerTimes: number[] = [];
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i]!;
        if (triggerTimes.length === 0 || line.startTime - triggerTimes[triggerTimes.length - 1]! >= 1.85) {
            triggerTimes.push(Math.max(0.4, line.startTime));
        }
    }

    const scheduleTimes: number[] = [];
    let cursor = 0.45;
    let idx = 0;
    while (cursor < duration) {
        const nextLine = idx < triggerTimes.length ? triggerTimes[idx]! : Number.POSITIVE_INFINITY;
        if (nextLine - cursor <= 2.6) {
            scheduleTimes.push(nextLine);
            cursor = nextLine + 2.1;
            idx += 1;
        } else {
            scheduleTimes.push(cursor);
            cursor += 2.5;
        }
    }

    const blooms: KeralaBloomEvent[] = scheduleTimes.map((at, bIdx) => {
        const bRng = createKeralaRng(`${safeSeed}:bloom:${bIdx}:${Math.round(at * 100)}`);
        const kind = BLOOM_KINDS[Math.floor(bRng() * BLOOM_KINDS.length)]!;
        const { motes, duration: lifeDur } = buildMotes(kind, bRng);
        return {
            id: `munnar-bloom-${bIdx}`,
            at,
            riseAt: Math.max(0, at - RISE_LEAD_SEC),
            sx: 0.14 + bRng() * 0.72,
            sy: 0.22 + bRng() * 0.36,
            kind,
            motes,
            duration: lifeDur,
        };
    });

    const mists: KeralaMistWisp[] = Array.from({ length: 12 }, (_, mIdx) => ({
        id: `munnar-mist-${mIdx}`,
        baseX: (mIdx / 12) + rng() * 0.08,
        baseY: 0.45 + (mIdx % 4) * 0.1 + rng() * 0.03,
        widthFrac: 0.36 + rng() * 0.28,
        heightFrac: 0.13 + rng() * 0.09,
        speed: (0.008 + rng() * 0.012) * (mIdx % 2 === 0 ? 1 : -0.8),
        alpha: 0.11 + rng() * 0.11,
    }));

    const petals: KeralaPetalPlan[] = Array.from({ length: 24 }, (_, pIdx) => ({
        id: `munnar-petal-${pIdx}`,
        baseX: rng(),
        phase: rng() * Math.PI * 2,
        speed: 0.035 + rng() * 0.045,
        swayAmp: 0.016 + rng() * 0.024,
        size: 5 + rng() * 5.5,
        colorIndex: pIdx,
        spinSpeed: (rng() - 0.5) * 1.9,
    }));

    return { seed: safeSeed, duration, blooms, mists, petals };
};

/**
 * Closed-form exponential-drag & drift sample at elapsed age `dt` seconds after bloom.
 * Guarantees deterministic Munnar blossom & firefly positions at any seek timestamp.
 */
export const sampleMunnarMote = (
    mote: KeralaMoteSpec,
    originX: number,
    originY: number,
    unitPx: number,
    dt: number,
): { x: number; y: number; alpha: number } => {
    if (dt < 0 || dt > mote.life) {
        return { x: originX, y: originY, alpha: 0 };
    }
    const k = Math.max(0.1, mote.drag);
    const decay = (1 - Math.exp(-k * dt)) / k;
    const vx = mote.vxNorm * unitPx;
    const vy = mote.vyNorm * unitPx;
    const vt = mote.driftYNorm * unitPx;

    const x = originX + vx * decay;
    const y = originY + vy * decay + vt * (dt - decay);
    const ratio = dt / mote.life;
    const env = ratio < 0.15 ? ratio / 0.15 : ratio > 0.65 ? Math.max(0, 1 - (ratio - 0.65) / 0.35) : 1;
    const pulse = 0.65 + 0.35 * Math.sin(dt * 12 * mote.twinkle + vx * 0.04);
    return { x, y, alpha: env * pulse };
};

/** Evaluates a gently rising valley firefly stream before a Neelakurinji halo opens. */
export const sampleMunnarRiseTrail = (
    bloom: KeralaBloomEvent,
    width: number,
    height: number,
    timeSec: number,
): { x: number; y: number; alpha: number } | null => {
    if (timeSec < bloom.riseAt || timeSec >= bloom.at) return null;
    const span = Math.max(0.05, bloom.at - bloom.riseAt);
    const u = (timeSec - bloom.riseAt) / span;
    const eased = 1 - (1 - u) * (1 - u);
    const targetX = bloom.sx * width;
    const startX = targetX + Math.sin(u * Math.PI * 2 + bloom.sx * 6) * (width * 0.02);
    const startY = height * 0.72;
    const targetY = bloom.sy * height;
    return {
        x: startX + (targetX - startX) * eased,
        y: startY + (targetY - startY) * eased,
        alpha: 0.7 * Math.sin(u * Math.PI),
    };
};

/** Breaks a lyric line safely into grapheme-preserving timed tokens (supports Malayalam ligatures & CJK/Latin). */
export const prepareKeralaLine = (line: Line | null | undefined): KeralaPreparedLine | null => {
    if (!line) return null;
    if (line.words && line.words.length > 0) {
        const tokens: KeralaPreparedToken[] = [];
        for (const word of line.words as readonly Word[]) {
            const rawText = word.text;
            const trimmed = rawText.trim();
            if (!trimmed) continue;
            const prev = tokens[tokens.length - 1];
            const spaceBefore = prev !== undefined && (/\s$/.test(prev.text) || /^\s/.test(rawText) || shouldInsertJoinSpace(prev.text, trimmed));
            tokens.push({
                text: trimmed,
                spaceBefore,
                startTime: word.startTime,
                endTime: Math.max(word.startTime + 0.04, word.endTime),
            });
        }
        return tokens.length > 0 ? { line, tokens } : null;
    }
    const text = line.fullText.trim();
    if (!text) return null;
    const start = line.startTime;
    const end = Math.max(start + 0.6, line.endTime || start + 3.2);
    const rawTokens: Array<{ text: string; spaceBefore: boolean }> = [];
    let latinWord = '';
    let pendingSpace = false;
    const pushWord = (word: string, explicitSpace: boolean) => {
        const prev = rawTokens[rawTokens.length - 1];
        const spaceBefore = prev !== undefined && (explicitSpace || shouldInsertJoinSpace(prev.text, word));
        rawTokens.push({ text: word, spaceBefore });
        pendingSpace = false;
    };
    for (const grapheme of splitLyricGraphemes(text)) {
        if (CJK_CHAR_RE.test(grapheme)) {
            if (latinWord) pushWord(latinWord, pendingSpace);
            latinWord = '';
            pushWord(grapheme, pendingSpace);
        } else if (/\s/.test(grapheme)) {
            if (latinWord) {
                pushWord(latinWord, pendingSpace);
                latinWord = '';
            }
            pendingSpace = true;
        } else {
            latinWord += grapheme;
        }
    }
    if (latinWord) pushWord(latinWord, pendingSpace);
    if (rawTokens.length === 0) return null;

    const step = (end - start) / rawTokens.length;
    return {
        line,
        tokens: rawTokens.map((tok, index) => ({
            text: tok.text,
            spaceBefore: tok.spaceBefore,
            startTime: start + index * step,
            endTime: start + (index + 1) * step,
        })),
    };
};

export const pickMoteColor = (colors: KeralaResolvedColors, colorIndex: number): number => {
    const arr = colors.fireflyHexes;
    return arr[((colorIndex % arr.length) + arr.length) % arr.length] ?? colors.frameHex;
};
