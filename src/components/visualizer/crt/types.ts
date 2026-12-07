import type { LyricRenderOverride } from '../../../types';
import { DEFAULT_LYRIC_RENDER_OVERRIDE } from '../../../utils/lyricRenderQuality';

// src/components/visualizer/crt/types.ts
// Retro CRT visualizer tuning types, value bounds, and defaults.

export const CRT_PHOSPHOR_PALETTES = ['green', 'amber', 'rgb-broadcast', 'theme'] as const;
export type CrtPhosphorPalette = (typeof CRT_PHOSPHOR_PALETTES)[number];

export interface CrtTuning {
    /** Offscreen buffer and WebGL surface resolution override. */
    render: LyricRenderOverride;
    /** CRT phosphor color profile. */
    palette: CrtPhosphorPalette;
    /** Horizontal scanline visibility multiplier (0..2). */
    scanlineIntensity: number;
    /** Barrel curvature and CRT bezel vignette strength (0..2). */
    curvature: number;
    /** Chromatic aberration and RGB subpixel triad spread (0..2). */
    chromaticAberration: number;
    /** Audio-reactive horizontal tear and glitch burst multiplier (0..2). */
    glitchReactivity: number;
    /** Broadcast HUD (REC badge, timecode, track readout, audio dB meter). */
    showBroadcastHud: boolean;
}

export type CrtNumberKey = { [K in keyof CrtTuning]: CrtTuning[K] extends number ? K : never }[keyof CrtTuning];

export const CRT_LIMITS: Record<CrtNumberKey, { min: number; max: number }> = {
    scanlineIntensity: { min: 0, max: 2 },
    curvature: { min: 0, max: 2 },
    chromaticAberration: { min: 0, max: 2 },
    glitchReactivity: { min: 0, max: 2 },
};

export const DEFAULT_CRT_TUNING: CrtTuning = {
    render: DEFAULT_LYRIC_RENDER_OVERRIDE,
    palette: 'rgb-broadcast',
    scanlineIntensity: 1,
    curvature: 1,
    chromaticAberration: 1,
    glitchReactivity: 1,
    showBroadcastHud: true,
};
