import type { Theme } from '../../../types';
import { colorWithAlpha, parseColorChannels } from '../colorMix';
import type { FisheyePalette } from './types';

// src/components/visualizer/fisheye/fisheyePalette.ts
// Resolves broadcast, vaporwave, emerald, and theme-derived colors for Fisheye TV.

export interface FisheyeResolvedColors {
    screenBg: string;
    glowCenter: string;
    bezelRgb: [number, number, number];
    wordBright: string;
    wordPrimary: string;
    wordTrail: string;
    wordGhost: string;
    wordGlow: string;
    accentMain: string;
    accentAlt: string;
    hudMuted: string;
    gridLine: string;
}

const rgbTupleFromHex = (hex: string, fallback: [number, number, number]): [number, number, number] => {
    const parsed = parseColorChannels(hex);
    if (!parsed) return fallback;
    return [parsed.r / 255, parsed.g / 255, parsed.b / 255];
};

/** Computes crisp phosphor & cabinet colors for the active Fisheye TV palette. */
export const resolveFisheyeColors = (
    palette: FisheyePalette,
    theme: Theme,
    isDaylight: boolean,
): FisheyeResolvedColors => {
    if (palette === 'vapor') {
        return {
            screenBg: '#090418',
            glowCenter: 'rgba(157, 78, 221, 0.22)',
            bezelRgb: [0.05, 0.03, 0.09],
            wordBright: '#ffffff',
            wordPrimary: '#f5d0fe',
            wordTrail: '#ff3cac',
            wordGhost: 'rgba(216, 180, 254, 0.34)',
            wordGlow: 'rgba(255, 60, 172, 0.72)',
            accentMain: '#00f5d4',
            accentAlt: '#ff3cac',
            hudMuted: 'rgba(226, 212, 255, 0.68)',
            gridLine: 'rgba(0, 245, 212, 0.14)',
        };
    }
    if (palette === 'emerald') {
        return {
            screenBg: '#03120b',
            glowCenter: 'rgba(34, 211, 238, 0.16)',
            bezelRgb: [0.03, 0.06, 0.05],
            wordBright: '#ffffff',
            wordPrimary: '#a7f3d0',
            wordTrail: '#34d399',
            wordGhost: 'rgba(110, 231, 183, 0.3)',
            wordGlow: 'rgba(52, 211, 153, 0.72)',
            accentMain: '#4dff91',
            accentAlt: '#ffe600',
            hudMuted: 'rgba(186, 248, 212, 0.66)',
            gridLine: 'rgba(77, 255, 145, 0.13)',
        };
    }
    if (palette === 'theme') {
        const primary = theme.primaryColor || '#67e8f9';
        const accent = theme.accentColor || '#f472b6';
        return {
            screenBg: isDaylight ? '#101424' : '#050814',
            glowCenter: colorWithAlpha(primary, 0.18),
            bezelRgb: rgbTupleFromHex(theme.backgroundColor, [0.04, 0.05, 0.08]),
            wordBright: '#ffffff',
            wordPrimary: colorWithAlpha(primary, 0.96),
            wordTrail: colorWithAlpha(accent, 0.88),
            wordGhost: colorWithAlpha(primary, 0.32),
            wordGlow: colorWithAlpha(primary, 0.72),
            accentMain: colorWithAlpha(accent, 0.96),
            accentAlt: colorWithAlpha(primary, 0.92),
            hudMuted: colorWithAlpha(primary, 0.62),
            gridLine: colorWithAlpha(primary, 0.14),
        };
    }
    return {
        screenBg: '#060916',
        glowCenter: 'rgba(56, 189, 248, 0.2)',
        bezelRgb: [0.04, 0.05, 0.09],
        wordBright: '#ffffff',
        wordPrimary: '#e0f2fe',
        wordTrail: '#38bdf8',
        wordGhost: 'rgba(186, 230, 253, 0.34)',
        wordGlow: 'rgba(56, 189, 248, 0.75)',
        accentMain: '#38bdf8',
        accentAlt: '#fb7185',
        hudMuted: 'rgba(203, 213, 225, 0.7)',
        gridLine: 'rgba(56, 189, 248, 0.14)',
    };
};
