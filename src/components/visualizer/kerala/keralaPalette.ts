import type { Theme } from '../../../types';
import type { KeralaPalette } from './types';

// src/components/visualizer/kerala/keralaPalette.ts
// Authentic Kerala Munnar palettes: Emerald Tea Mist, Neelakurinji Bloom, Kolukkumalai Sunrise, and Monsoon Cascade.

export interface KeralaResolvedColors {
    skyTop: string;
    skyMid: string;
    skyHorizon: string;
    ridgeFarHex: number;
    ridgeMidHex: number;
    ridgeNearHex: number;
    teaHighlightHex: number;
    mistHex: number;
    waterfallHex: number;
    frameHex: number;
    frameCss: string;
    litCore: string;
    litGlow: string;
    highlightAccentCss: string;
    kurinjiHex: number;
    kurinjiRimHex: number;
    unlitInk: string;
    mutedHud: string;
    fireflyHexes: number[];
    petalHexes: number[];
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

/** Resolves sky stops, Western Ghats tea-hill layers, mist tint, waterfall glow, and blossom colors. */
export const resolveKeralaColors = (
    palette: KeralaPalette,
    theme: Theme,
    isDaylight: boolean,
): KeralaResolvedColors => {
    switch (palette) {
        case 'neelakurinji':
            return {
                skyTop: isDaylight ? '#1b1d4a' : '#08091f',
                skyMid: isDaylight ? '#2b2868' : '#13163b',
                skyHorizon: '#352661',
                ridgeFarHex: 0x1d1b4b,
                ridgeMidHex: 0x131136,
                ridgeNearHex: 0x090821,
                teaHighlightHex: 0x818cf8,
                mistHex: 0xc4b5fd,
                waterfallHex: 0xa5b4fc,
                frameHex: 0xa78bfa,
                frameCss: '#a78bfa',
                litCore: '#f5f3ff',
                litGlow: '#8b5cf6',
                highlightAccentCss: '#fde68a',
                kurinjiHex: 0x7c3aed,
                kurinjiRimHex: 0xc4b5fd,
                unlitInk: 'rgba(221, 214, 254, 0.44)',
                mutedHud: 'rgba(196, 181, 253, 0.85)',
                fireflyHexes: [0xa78bfa, 0xc084fc, 0x818cf8, 0xfde68a, 0xe879f9],
                petalHexes: [0x8b5cf6, 0xa78bfa, 0xc4b5fd, 0x6366f1],
            };
        case 'sunrise':
            return {
                skyTop: '#161332',
                skyMid: '#4c1d3d',
                skyHorizon: '#b45309',
                ridgeFarHex: 0x3b1d2e,
                ridgeMidHex: 0x1f2419,
                ridgeNearHex: 0x0e140d,
                teaHighlightHex: 0xf59e0b,
                mistHex: 0xfed7aa,
                waterfallHex: 0xfde68a,
                frameHex: 0xfbbf24,
                frameCss: '#fbbf24',
                litCore: '#fffbeb',
                litGlow: '#f59e0b',
                highlightAccentCss: '#fde68a',
                kurinjiHex: 0x8b5cf6,
                kurinjiRimHex: 0xfde68a,
                unlitInk: 'rgba(254, 243, 199, 0.44)',
                mutedHud: 'rgba(253, 186, 116, 0.86)',
                fireflyHexes: [0xfde68a, 0xfbbf24, 0xfb923c, 0xfca5a5],
                petalHexes: [0xfbbf24, 0xfb923c, 0xfef08a],
            };
        case 'monsoon':
            return {
                skyTop: '#05141f',
                skyMid: '#0b293b',
                skyHorizon: '#164e63',
                ridgeFarHex: 0x0f3b4a,
                ridgeMidHex: 0x0a2933,
                ridgeNearHex: 0x04171d,
                teaHighlightHex: 0x2dd4bf,
                mistHex: 0xcffafe,
                waterfallHex: 0x67e8f9,
                frameHex: 0x38bdf8,
                frameCss: '#38bdf8',
                litCore: '#ecfeff',
                litGlow: '#22d3ee',
                highlightAccentCss: '#a7f3d0',
                kurinjiHex: 0x6366f1,
                kurinjiRimHex: 0x67e8f9,
                unlitInk: 'rgba(165, 243, 252, 0.42)',
                mutedHud: 'rgba(103, 232, 249, 0.84)',
                fireflyHexes: [0x67e8f9, 0x5eead4, 0xa7f3d0, 0xe0f2fe],
                petalHexes: [0x99f6e4, 0x67e8f9, 0xa5f3fc],
            };
        case 'theme': {
            const pHex = parseCssHex(theme.primaryColor, 0x34d399);
            const aHex = parseCssHex(theme.accentColor, 0xa78bfa);
            const sHex = parseCssHex(theme.secondaryColor, 0x6ee7b7);
            return {
                skyTop: isDaylight ? '#102621' : '#061210',
                skyMid: isDaylight ? '#1b3d35' : '#0c231e',
                skyHorizon: '#16382f',
                ridgeFarHex: 0x13382e,
                ridgeMidHex: 0x0c2820,
                ridgeNearHex: 0x061712,
                teaHighlightHex: pHex,
                mistHex: 0xd1fae5,
                waterfallHex: sHex,
                frameHex: aHex,
                frameCss: theme.accentColor || '#34d399',
                litCore: '#ffffff',
                litGlow: theme.primaryColor || '#34d399',
                highlightAccentCss: theme.accentColor || '#fde68a',
                kurinjiHex: aHex,
                kurinjiRimHex: 0xc4b5fd,
                unlitInk: 'rgba(236, 253, 245, 0.42)',
                mutedHud: 'rgba(209, 250, 229, 0.8)',
                fireflyHexes: [pHex, aHex, sHex, 0xfef08a],
                petalHexes: [pHex, aHex, sHex],
            };
        }
        case 'mist':
        default:
            return {
                skyTop: isDaylight ? '#0c3026' : '#031712',
                skyMid: isDaylight ? '#154d3e' : '#082b21',
                skyHorizon: '#164c3b',
                ridgeFarHex: 0x0f4c3a,
                ridgeMidHex: 0x093629,
                ridgeNearHex: 0x042119,
                teaHighlightHex: 0x34d399,
                mistHex: 0xd1fae5,
                waterfallHex: 0x99f6e4,
                frameHex: 0x6ee7b7,
                frameCss: '#6ee7b7',
                litCore: '#f8fffb',
                litGlow: '#34d399',
                highlightAccentCss: '#fde68a',
                kurinjiHex: 0x7c3aed,
                kurinjiRimHex: 0xc4b5fd,
                unlitInk: 'rgba(209, 250, 229, 0.42)',
                mutedHud: 'rgba(167, 243, 208, 0.88)',
                fireflyHexes: [0xfde68a, 0xfef08a, 0xbef264, 0x6ee7b7, 0xc4b5fd],
                petalHexes: [0x8b5cf6, 0xa78bfa, 0xc4b5fd, 0x6366f1],
            };
    }
};
