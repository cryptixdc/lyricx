import type { Theme } from '../../../types';
import { colorWithAlpha } from '../colorMix';
import type { NeonPalette } from './types';

// src/components/visualizer/neon/neonPalette.ts
// Resolves electric gas-discharge neon colors for Cyber, Synthwave, Toxic, and Theme profiles.

export interface NeonResolvedColors {
    bgTop: string;
    bgBottom: string;
    coreWhite: string;
    primaryTube: string;
    secondaryTube: string;
    haloPrimary: string;
    haloSecondary: string;
    unlitFill: string;
    beamLine: string;
    mutedHud: string;
}

/** Resolves saturated neon gas-tube colors and dark backdrop tones for the Neon visualizer. */
export const resolveNeonColors = (
    palette: NeonPalette,
    theme: Theme,
    isDaylight: boolean,
): NeonResolvedColors => {
    if (palette === 'synthwave') {
        return {
            bgTop: '#080214',
            bgBottom: '#160426',
            coreWhite: '#fff8ff',
            primaryTube: '#ff2a85',
            secondaryTube: '#ffb000',
            haloPrimary: 'rgba(255, 42, 133, 0.72)',
            haloSecondary: 'rgba(255, 176, 0, 0.66)',
            unlitFill: 'rgba(255, 198, 232, 0.24)',
            beamLine: 'rgba(255, 42, 133, 0.28)',
            mutedHud: 'rgba(255, 200, 235, 0.72)',
        };
    }
    if (palette === 'toxic') {
        return {
            bgTop: '#030b06',
            bgBottom: '#061a10',
            coreWhite: '#f6fff7',
            primaryTube: '#39ff14',
            secondaryTube: '#00f5d4',
            haloPrimary: 'rgba(57, 255, 20, 0.72)',
            haloSecondary: 'rgba(0, 245, 212, 0.65)',
            unlitFill: 'rgba(176, 255, 185, 0.24)',
            beamLine: 'rgba(57, 255, 20, 0.26)',
            mutedHud: 'rgba(185, 255, 205, 0.72)',
        };
    }
    if (palette === 'theme') {
        const main = theme.primaryColor || '#00f5d4';
        const sub = theme.accentColor || theme.secondaryColor || '#ff2a85';
        return {
            bgTop: isDaylight ? '#101424' : '#050712',
            bgBottom: isDaylight ? '#1a1f36' : '#0b0e1e',
            coreWhite: '#ffffff',
            primaryTube: main,
            secondaryTube: sub,
            haloPrimary: colorWithAlpha(main, 0.7),
            haloSecondary: colorWithAlpha(sub, 0.64),
            unlitFill: colorWithAlpha(main, 0.24),
            beamLine: colorWithAlpha(main, 0.25),
            mutedHud: colorWithAlpha(theme.secondaryColor || main, 0.74),
        };
    }
    return {
        bgTop: '#04060e',
        bgBottom: '#090b1d',
        coreWhite: '#f8feff',
        primaryTube: '#00f5d4',
        secondaryTube: '#ff2a85',
        haloPrimary: 'rgba(0, 245, 212, 0.76)',
        haloSecondary: 'rgba(255, 42, 133, 0.68)',
        unlitFill: 'rgba(205, 245, 255, 0.24)',
        beamLine: 'rgba(0, 245, 212, 0.26)',
        mutedHud: 'rgba(196, 242, 255, 0.74)',
    };
};
