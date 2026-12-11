import type { LyricRenderOverride } from '../../../types';
import { DEFAULT_LYRIC_RENDER_OVERRIDE } from '../../../utils/lyricRenderQuality';

// src/components/visualizer/neon/types.ts
// Neon gas-discharge visualizer tuning types, value bounds, and defaults.

export const NEON_PALETTES = ['cyber', 'synthwave', 'toxic', 'theme'] as const;
export type NeonPalette = (typeof NEON_PALETTES)[number];

export interface NeonTuning {
    /** Offscreen buffer and canvas resolution override. */
    render: LyricRenderOverride;
    /** Color profile for dual-tube neon glow and laser beams. */
    palette: NeonPalette;
    /** Additive neon tube halo glow strength (0..2). */
    tubeGlow: number;
    /** Beat-driven lyric neon strobe & surge intensity (0..2). */
    pulseIntensity: number;
    /** Speed multiplier for reactive 2D laser beams & scan sweep (0..2). */
    laserSpeed: number;
    /** Draw hollow gas-discharge glass tube border around syllables. */
    tubeOutline: boolean;
    /** Render reactive neon horizon scan lines and side EQ pillars. */
    laserHorizon: boolean;
}

export type NeonNumberKey = { [K in keyof NeonTuning]: NeonTuning[K] extends number ? K : never }[keyof NeonTuning];

export const NEON_LIMITS: Record<NeonNumberKey, { min: number; max: number }> = {
    tubeGlow: { min: 0, max: 2 },
    pulseIntensity: { min: 0, max: 2 },
    laserSpeed: { min: 0, max: 2 },
};

export const DEFAULT_NEON_TUNING: NeonTuning = {
    render: DEFAULT_LYRIC_RENDER_OVERRIDE,
    palette: 'cyber',
    tubeGlow: 1.15,
    pulseIntensity: 1.1,
    laserSpeed: 1,
    tubeOutline: true,
    laserHorizon: true,
};
