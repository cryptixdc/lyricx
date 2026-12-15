import type { Theme } from '../../../types';
import type { AlleppeyPalette } from './types';

// src/components/visualizer/alleppey/alleppeyPalette.ts
// Authentic Alleppey Backwaters palettes: Monsoon Lagoon Night, Vallam Lantern Dusk, Emerald Vembanad, and Starlit Midnight.

export interface AlleppeyResolvedColors {
    skyTop: string;
    skyMid: string;
    skyHorizon: string;
    waterTintHex: number;
    waterDeepHex: number;
    silhouetteHex: number;
    mistHex: number;
    rainHex: number;
    lanternHex: number;
    lanternCss: string;
    fireflyHexes: number[];
    litCore: string;
    litGlow: string;
    accentCss: string;
    unlitInk: string;
    mutedHud: string;
    frameCss: string;
}

const parseCssHex = (color: string | undefined, fallback: number): number => {
    if (!color) return fallback;
    const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim());
    if (!match) return fallback;
    let hex = match[1];
    if (hex.length === 3) {
        hex = hex.split('').map(c => `${c}${c}`).join('');
    }
    return Number.parseInt(hex, 16);
};

/** Resolves monsoon sky, rippling dark-emerald lagoon tint, palm silhouettes, and lantern colors. */
export const resolveAlleppeyColors = (
    palette: AlleppeyPalette,
    theme: Theme,
    isDaylight: boolean,
): AlleppeyResolvedColors => {
    switch (palette) {
        case 'lantern':
            return {
                skyTop: '#130b1d',
                skyMid: '#2a162d',
                skyHorizon: '#633118',
                waterTintHex: 0x0b2920,
                waterDeepHex: 0x03100d,
                silhouetteHex: 0x050908,
                mistHex: 0xfde68a,
                rainHex: 0xfed7aa,
                lanternHex: 0xfbbf24,
                lanternCss: '#fbbf24',
                fireflyHexes: [0xfde68a, 0xfbbf24, 0xfb923c, 0xa7f3d0],
                litCore: '#fffbeb',
                litGlow: '#f59e0b',
                accentCss: '#fde68a',
                unlitInk: 'rgba(254, 243, 199, 0.45)',
                mutedHud: 'rgba(253, 230, 138, 0.85)',
                frameCss: '#fbbf24',
            };
        case 'emerald':
            return {
                skyTop: isDaylight ? '#0c241c' : '#020e0a',
                skyMid: isDaylight ? '#153b2f' : '#062119',
                skyHorizon: '#0e3c2f',
                waterTintHex: 0x08382a,
                waterDeepHex: 0x02120d,
                silhouetteHex: 0x020c09,
                mistHex: 0x6ee7b7,
                rainHex: 0xa7f3d0,
                lanternHex: 0xfde68a,
                lanternCss: '#34d399',
                fireflyHexes: [0x6ee7b7, 0xfde68a, 0x34d399, 0xfef08a],
                litCore: '#ecfdf5',
                litGlow: '#10b981',
                accentCss: '#6ee7b7',
                unlitInk: 'rgba(209, 250, 229, 0.45)',
                mutedHud: 'rgba(110, 231, 183, 0.85)',
                frameCss: '#34d399',
            };
        case 'midnight':
            return {
                skyTop: '#040814',
                skyMid: '#0a172b',
                skyHorizon: '#122b40',
                waterTintHex: 0x092433,
                waterDeepHex: 0x030c14,
                silhouetteHex: 0x03070e,
                mistHex: 0x99f6e4,
                rainHex: 0xbae6fd,
                lanternHex: 0xfde68a,
                lanternCss: '#fde68a',
                fireflyHexes: [0xfde68a, 0x67e8f9, 0xa7f3d0, 0xfef08a],
                litCore: '#f0fdfa',
                litGlow: '#38bdf8',
                accentCss: '#fde68a',
                unlitInk: 'rgba(224, 242, 254, 0.46)',
                mutedHud: 'rgba(186, 230, 253, 0.85)',
                frameCss: '#fde68a',
            };
        case 'theme': {
            const pHex = parseCssHex(theme.primaryColor, 0x34d399);
            const aHex = parseCssHex(theme.accentColor, 0xfde68a);
            const sHex = parseCssHex(theme.secondaryColor, 0x6ee7b7);
            return {
                skyTop: isDaylight ? '#0d221c' : '#030f0c',
                skyMid: isDaylight ? '#17382e' : '#071f19',
                skyHorizon: '#0e362c',
                waterTintHex: pHex,
                waterDeepHex: 0x03110d,
                silhouetteHex: 0x030a08,
                mistHex: sHex,
                rainHex: sHex,
                lanternHex: aHex,
                lanternCss: theme.accentColor || '#fde68a',
                fireflyHexes: [aHex, pHex, sHex, 0xfde68a],
                litCore: '#ffffff',
                litGlow: theme.primaryColor || '#10b981',
                accentCss: theme.accentColor || '#fde68a',
                unlitInk: 'rgba(236, 253, 245, 0.45)',
                mutedHud: 'rgba(209, 250, 229, 0.82)',
                frameCss: theme.primaryColor || '#34d399',
            };
        }
        case 'monsoon':
        default:
            return {
                skyTop: isDaylight ? '#0c231c' : '#030f0c',
                skyMid: isDaylight ? '#15382e' : '#08231c',
                skyHorizon: '#103c32',
                waterTintHex: 0x0a3428,
                waterDeepHex: 0x02100c,
                silhouetteHex: 0x020a07,
                mistHex: 0x99f6e4,
                rainHex: 0xcffafe,
                lanternHex: 0xfde68a,
                lanternCss: '#fde68a',
                fireflyHexes: [0xfde68a, 0x6ee7b7, 0xfbbf24, 0xfef08a, 0x34d399],
                litCore: '#fffbeb',
                litGlow: '#f59e0b',
                accentCss: '#fde68a',
                unlitInk: 'rgba(209, 250, 229, 0.46)',
                mutedHud: 'rgba(167, 243, 208, 0.84)',
                frameCss: '#fde68a',
            };
    }
};
