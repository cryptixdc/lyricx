import type { LyricRenderOverride } from '../../../types';
import { DEFAULT_LYRIC_RENDER_OVERRIDE } from '../../../utils/lyricRenderQuality';

// src/components/visualizer/kerala/types.ts
// Kerala Munnar misty tea-hill visualizer tuning types, value bounds, and defaults.

export const KERALA_PALETTES = ['mist', 'neelakurinji', 'sunrise', 'monsoon', 'theme'] as const;
export type KeralaPalette = (typeof KERALA_PALETTES)[number];

export interface KeralaTuning {
    /** Offscreen canvas resolution and MSAA override passed into the Three.js WebGL host. */
    render: LyricRenderOverride;
    /** Munnar seasonal landscape palette: Tea Mist, Neelakurinji Bloom, Kolukkumalai Sunrise, Monsoon, or App Theme. */
    palette: KeralaPalette;
    /** Density multiplier for deterministic Neelakurinji blossom & valley firefly bursts (0..2). */
    fireflyAmount: number;
    /** Intensity of drifting Western Ghats valley mist & cloud bands (0..2). */
    mistDensity: number;
    /** Rolling breeze & parallax breathing speed across terraced tea ridges (0..2). */
    breezeSway: number;
    /** Mountain sky twilight/dawn gradient opacity (0..1, 0 lets the shared app backdrop show through). */
    sky: number;
    /** Syllable-locked gentle upward mist lift animation amplitude (0..2). */
    textMotion: number;
    /** Full-screen WebGL bloom strength boosted on high-energy chorus peaks (0..2). */
    bloom: number;
    /** Draw the minimalist emerald-and-mist double contour frame & Munnar stage tag. */
    mountainFrame: boolean;
    /** Draw the shimmering Western Ghats mountain waterfall cascade & mist spray. */
    showWaterfall: boolean;
}

export type KeralaNumberKey = { [K in keyof KeralaTuning]: KeralaTuning[K] extends number ? K : never }[keyof KeralaTuning];

export const KERALA_LIMITS: Record<KeralaNumberKey, { min: number; max: number }> = {
    fireflyAmount: { min: 0, max: 2 },
    mistDensity: { min: 0, max: 2 },
    breezeSway: { min: 0, max: 2 },
    sky: { min: 0, max: 1 },
    textMotion: { min: 0, max: 2 },
    bloom: { min: 0, max: 2 },
};

export const DEFAULT_KERALA_TUNING: KeralaTuning = {
    render: DEFAULT_LYRIC_RENDER_OVERRIDE,
    palette: 'mist',
    fireflyAmount: 1.05,
    mistDensity: 1.0,
    breezeSway: 1.0,
    sky: 0.92,
    textMotion: 1.0,
    bloom: 0.72,
    mountainFrame: true,
    showWaterfall: true,
};
