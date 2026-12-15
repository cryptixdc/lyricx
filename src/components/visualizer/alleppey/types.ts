import type { LyricRenderOverride } from '../../../types';
import { DEFAULT_LYRIC_RENDER_OVERRIDE } from '../../../utils/lyricRenderQuality';

// src/components/visualizer/alleppey/types.ts
// Alleppey Backwaters monsoon night 3D visualizer tuning types, value bounds, and defaults.

export const ALLEPPEY_PALETTES = ['monsoon', 'lantern', 'emerald', 'midnight', 'theme'] as const;
export type AlleppeyPalette = (typeof ALLEPPEY_PALETTES)[number];

export interface AlleppeyTuning {
    /** Offscreen canvas resolution and MSAA override passed into the Three.js WebGL host. */
    render: LyricRenderOverride;
    /** Alleppey backwater atmosphere palette: Monsoon Night, Vallam Lantern, Emerald Lagoon, Midnight, or Theme. */
    palette: AlleppeyPalette;
    /** Rain streak & bass-triggered water ripple intensity (0..2). */
    rainAmount: number;
    /** Warm floating oil-lantern & firefly glow intensity (0..2). */
    lanternGlow: number;
    /** Lagoon ripple wave & palm monsoon wind sway multiplier (0..2). */
    waveMotion: number;
    /** Monsoon sky gradient & cloud opacity (0..1, 0 lets the shared app backdrop show through). */
    sky: number;
    /** Lantern-glide word choreography & droplet shockwave amplitude (0..2). */
    textMotion: number;
    /** Full-screen post-processing bloom intensity (0..2). */
    bloom: number;
    /** Draw the minimalist golden brass-and-emerald backwater frame & stage HUD. */
    backwaterFrame: boolean;
    /** Show the drifting silhouetted Kettuvallam Kerala houseboat across the horizon. */
    showHouseboat: boolean;
}

export type AlleppeyNumberKey = { [K in keyof AlleppeyTuning]: AlleppeyTuning[K] extends number ? K : never }[keyof AlleppeyTuning];

export const ALLEPPEY_LIMITS: Record<AlleppeyNumberKey, { min: number; max: number }> = {
    rainAmount: { min: 0, max: 2 },
    lanternGlow: { min: 0, max: 2 },
    waveMotion: { min: 0, max: 2 },
    sky: { min: 0, max: 1 },
    textMotion: { min: 0, max: 2 },
    bloom: { min: 0, max: 2 },
};

export const DEFAULT_ALLEPPEY_TUNING: AlleppeyTuning = {
    render: DEFAULT_LYRIC_RENDER_OVERRIDE,
    palette: 'monsoon',
    rainAmount: 1.05,
    lanternGlow: 1.1,
    waveMotion: 1.0,
    sky: 0.94,
    textMotion: 1.0,
    bloom: 0.78,
    backwaterFrame: true,
    showHouseboat: true,
};
