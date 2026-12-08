import { describe, expect, it } from 'vitest';
import { resolveFisheyeColors } from '../../../src/components/visualizer/fisheye/fisheyePalette';
import { normalizeFisheyeTuning } from '../../../src/components/visualizer/fisheye/tuning';
import {
    DEFAULT_FISHEYE_TUNING,
    FISHEYE_LIMITS,
    FISHEYE_PALETTES,
} from '../../../src/components/visualizer/fisheye/types';
import type { Theme } from '../../../src/types';

// test/unit/visualizer/fisheyeVisualizer.test.ts
// Verifies Fisheye TV tuning bounds normalization and palette color resolution.

const BASE_THEME: Theme = {
    name: 'Test Theme',
    backgroundColor: '#101218',
    primaryColor: '#2233aa',
    secondaryColor: '#6677cc',
    accentColor: '#33ddee',
    fontStyle: 'sans',
    fontWeight: 700,
    animationIntensity: 'normal',
};

describe('Fisheye TV tuning normalization', () => {
    it('falls back to DEFAULT_FISHEYE_TUNING for null, primitives, and malformed objects', () => {
        expect(normalizeFisheyeTuning(null)).toEqual(DEFAULT_FISHEYE_TUNING);
        expect(normalizeFisheyeTuning('invalid')).toEqual(DEFAULT_FISHEYE_TUNING);
        expect(normalizeFisheyeTuning({
            palette: 'invalid-palette',
            lensStrength: Number.NaN,
            chromaticSplit: Number.POSITIVE_INFINITY,
            scanlineDepth: '2',
            motionBounce: undefined,
            tvFrame: 'yes',
            showChannelHud: 1,
        })).toEqual(DEFAULT_FISHEYE_TUNING);
    });

    it('clamps numeric parameters to FISHEYE_LIMITS and accepts valid palettes and flags', () => {
        const result = normalizeFisheyeTuning({
            palette: 'vapor',
            lensStrength: 99,
            chromaticSplit: -5,
            scanlineDepth: 1.4,
            motionBounce: 0.65,
            tvFrame: false,
            showChannelHud: false,
        });
        expect(result).toEqual({
            render: DEFAULT_FISHEYE_TUNING.render,
            palette: 'vapor',
            lensStrength: FISHEYE_LIMITS.lensStrength.max,
            chromaticSplit: FISHEYE_LIMITS.chromaticSplit.min,
            scanlineDepth: 1.4,
            motionBounce: 0.65,
            tvFrame: false,
            showChannelHud: false,
        });
    });
});

describe('Fisheye TV palette resolution', () => {
    it.each(FISHEYE_PALETTES)('returns complete screen, bezel, and accent colors for %s in dark and daylight modes', (palette) => {
        for (const isDaylight of [false, true]) {
            const colors = resolveFisheyeColors(palette, BASE_THEME, isDaylight);
            expect(colors.screenBg).toMatch(/^#/);
            expect(colors.wordBright).toMatch(/^#/);
            expect(colors.bezelRgb).toHaveLength(3);
            for (const ch of colors.bezelRgb) {
                expect(ch).toBeGreaterThanOrEqual(0);
                expect(ch).toBeLessThanOrEqual(1);
            }
            expect(colors.accentMain).toBeTruthy();
            expect(colors.accentAlt).toBeTruthy();
            expect(colors.gridLine).toBeTruthy();
        }
    });
});
