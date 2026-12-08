import type { LyricRenderOverride } from '../../../types';
import { DEFAULT_LYRIC_RENDER_OVERRIDE } from '../../../utils/lyricRenderQuality';

// src/components/visualizer/fisheye/types.ts
// Fisheye TV visualizer tuning types, value bounds, and defaults.

export const FISHEYE_PALETTES = ['broadcast', 'vapor', 'emerald', 'theme'] as const;
export type FisheyePalette = (typeof FISHEYE_PALETTES)[number];

export interface FisheyeTuning {
    /** Offscreen buffer and WebGL surface resolution override. */
    render: LyricRenderOverride;
    /** Color palette profile for tube phosphor and channel overlays. */
    palette: FisheyePalette;
    /** Convex spherical fisheye glass bulge factor (0..1.6). */
    lensStrength: number;
    /** Edge RGB chromatic prism dispersion (0..2). */
    chromaticSplit: number;
    /** Curved phosphor scanline depth (0..2). */
    scanlineDepth: number;
    /** Kinetic channel-flip entrance and audio bounce intensity (0..2). */
    motionBounce: number;
    /** Rounded retro television cabinet bezel and glass reflection. */
    tvFrame: boolean;
    /** Live channel bumper, VU EQ spectrum, and track lower-third HUD. */
    showChannelHud: boolean;
}

export type FisheyeNumberKey = { [K in keyof FisheyeTuning]: FisheyeTuning[K] extends number ? K : never }[keyof FisheyeTuning];

export const FISHEYE_LIMITS: Record<FisheyeNumberKey, { min: number; max: number }> = {
    lensStrength: { min: 0, max: 1.6 },
    chromaticSplit: { min: 0, max: 2 },
    scanlineDepth: { min: 0, max: 2 },
    motionBounce: { min: 0, max: 2 },
};

export const DEFAULT_FISHEYE_TUNING: FisheyeTuning = {
    render: DEFAULT_LYRIC_RENDER_OVERRIDE,
    palette: 'broadcast',
    lensStrength: 1.1,
    chromaticSplit: 1,
    scanlineDepth: 0.75,
    motionBounce: 1.1,
    tvFrame: true,
    showChannelHud: true,
};
