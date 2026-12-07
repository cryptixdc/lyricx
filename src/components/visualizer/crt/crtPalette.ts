import type { Theme } from '../../../types';
import { colorWithAlpha, parseColorChannels } from '../colorMix';
import type { CrtPhosphorPalette } from './types';

// src/components/visualizer/crt/crtPalette.ts
// Resolves phosphor color schemes for the CRT tube interior, bezel, scanlines, and broadcast HUD.

type Rgb = [number, number, number];

const toHsl = ([r, g, b]: Rgb): Rgb => {
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    const d = max - min;
    if (d === 0) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1));
    const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h / 6, s, l];
};

const fromHsl = ([h, s, l]: Rgb): Rgb => {
    const k = (n: number) => (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
    return [f(0), f(8), f(4)];
};

const liftPhosphorHex = (color: string | undefined, fallbackHex: string, minLightness = 0.72): string => {
    const parsed = color ? parseColorChannels(color) : null;
    if (!parsed) return fallbackHex;
    const [h, s, l] = toHsl([parsed.r / 255, parsed.g / 255, parsed.b / 255]);
    const lifted = fromHsl([h, s > 0.08 ? Math.max(0.5, s) : s, Math.min(0.92, Math.max(minLightness, l))]);
    const toHex = (v: number) => Math.round(Math.max(0, Math.min(255, v * 255))).toString(16).padStart(2, '0');
    return `#${toHex(lifted[0])}${toHex(lifted[1])}${toHex(lifted[2])}`;
};

export interface CrtResolvedColors {
    outerBg: string;
    screenBg: string;
    phosphorBright: string;
    phosphorPrimary: string;
    phosphorTrail: string;
    phosphorGhost: string;
    phosphorGlow: string;
    hudAccent: string;
    hudRec: string;
    hudMuted: string;
    gridLine: string;
    triadTint: number;
}

/** Computes concrete canvas and shader colors for a phosphor palette and current theme. */
export const resolveCrtColors = (
    palette: CrtPhosphorPalette,
    theme: Theme,
    isDaylight: boolean,
): CrtResolvedColors => {
    switch (palette) {
        case 'green':
            return {
                outerBg: '#020604',
                screenBg: '#041108',
                phosphorBright: '#d6ffe6',
                phosphorPrimary: '#4aff96',
                phosphorTrail: '#1ed96a',
                phosphorGhost: 'rgba(74, 255, 150, 0.28)',
                phosphorGlow: 'rgba(61, 255, 143, 0.65)',
                hudAccent: '#5cff9e',
                hudRec: '#ff4f5e',
                hudMuted: 'rgba(164, 255, 198, 0.52)',
                gridLine: 'rgba(74, 255, 150, 0.08)',
                triadTint: 0.7,
            };
        case 'amber':
            return {
                outerBg: '#070402',
                screenBg: '#120a03',
                phosphorBright: '#fff1cc',
                phosphorPrimary: '#ffb84d',
                phosphorTrail: '#e08924',
                phosphorGhost: 'rgba(255, 184, 77, 0.28)',
                phosphorGlow: 'rgba(255, 175, 56, 0.65)',
                hudAccent: '#ffc966',
                hudRec: '#ff5c47',
                hudMuted: 'rgba(255, 214, 148, 0.54)',
                gridLine: 'rgba(255, 184, 77, 0.08)',
                triadTint: 0.65,
            };
        case 'theme': {
            const primary = liftPhosphorHex(theme.primaryColor, '#e6f4ff', 0.74);
            const bright = liftPhosphorHex(theme.primaryColor, '#ffffff', 0.88);
            const accent = liftPhosphorHex(theme.accentColor || theme.primaryColor, '#70e1ff', 0.68);
            const secondary = liftPhosphorHex(theme.secondaryColor, accent, 0.68);
            const darkScreen = isDaylight ? '#10131b' : '#06080f';
            return {
                outerBg: '#030408',
                screenBg: darkScreen,
                phosphorBright: bright,
                phosphorPrimary: primary,
                phosphorTrail: secondary,
                phosphorGhost: colorWithAlpha(primary, 0.34),
                phosphorGlow: colorWithAlpha(accent, 0.65),
                hudAccent: accent,
                hudRec: '#ff4b6e',
                hudMuted: colorWithAlpha(primary, 0.58),
                gridLine: colorWithAlpha(accent, 0.09),
                triadTint: 0.75,
            };
        }
        case 'rgb-broadcast':
        default:
            return {
                outerBg: '#03050a',
                screenBg: '#060a14',
                phosphorBright: '#f6fbff',
                phosphorPrimary: '#47f0ff',
                phosphorTrail: '#ff52a8',
                phosphorGhost: 'rgba(182, 224, 255, 0.28)',
                phosphorGlow: 'rgba(71, 240, 255, 0.64)',
                hudAccent: '#47f0ff',
                hudRec: '#ff4264',
                hudMuted: 'rgba(206, 228, 255, 0.56)',
                gridLine: 'rgba(110, 195, 255, 0.08)',
                triadTint: 1.0,
            };
    }
};
