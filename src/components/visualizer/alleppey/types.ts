import type { LyricRenderOverride } from '../../../types';
import { DEFAULT_LYRIC_RENDER_OVERRIDE } from '../../../utils/lyricRenderQuality';

// src/components/visualizer/alleppey/types.ts
// Tuning types, limits, and defaults for the Alappuzha Backwaters Three.js visualizer.

export const ALLEPPEY_PALETTES = ['goldenHour', 'monsoon', 'lantern', 'dawn'] as const;
export type AlleppeyPalette = (typeof ALLEPPEY_PALETTES)[number];

export const ALLEPPEY_QUALITY_LEVELS = ['auto', 'low', 'medium', 'high'] as const;
export type AlleppeyQuality = (typeof ALLEPPEY_QUALITY_LEVELS)[number];

export interface AlleppeyTuning {
    render: LyricRenderOverride;
    palette: AlleppeyPalette;
    reflectionIntensity: number;
    waterCalmness: number;
    showLyricReflection: boolean;
    lanternGlow: number;
    cameraDrift: number;
    quality: AlleppeyQuality;
    rainAmount: number;
    sky: number;
    textMotion: number;
    bloom: number;
    backwaterFrame: boolean;
    showHouseboat: boolean;
}

export const ALLEPPEY_LIMITS = {
    reflectionIntensity: { min: 0, max: 1.5 },
    waterCalmness: { min: 0, max: 2 },
    lanternGlow: { min: 0, max: 2 },
    cameraDrift: { min: 0, max: 2 },
    rainAmount: { min: 0, max: 2 },
    sky: { min: 0, max: 1 },
    textMotion: { min: 0, max: 2 },
    bloom: { min: 0, max: 2 },
} as const;

export type AlleppeyNumberKey = keyof typeof ALLEPPEY_LIMITS;

export const DEFAULT_ALLEPPEY_TUNING: AlleppeyTuning = {
    render: DEFAULT_LYRIC_RENDER_OVERRIDE,
    palette: 'goldenHour',
    reflectionIntensity: 1.0,
    waterCalmness: 1.0,
    showLyricReflection: true,
    lanternGlow: 1.0,
    cameraDrift: 1.0,
    quality: 'auto',
    rainAmount: 0.75,
    sky: 0.96,
    textMotion: 1.0,
    bloom: 0.72,
    backwaterFrame: true,
    showHouseboat: true,
};
