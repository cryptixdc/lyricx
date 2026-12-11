import { describe, expect, it } from 'vitest';
import { resolveNeonColors } from '../../../src/components/visualizer/neon/neonPalette';
import { normalizeNeonTuning } from '../../../src/components/visualizer/neon/tuning';
import {
    DEFAULT_NEON_TUNING,
    NEON_LIMITS,
    NEON_PALETTES,
} from '../../../src/components/visualizer/neon/types';
import type { Theme } from '../../../src/types';

// test/unit/visualizer/neonVisualizer.test.ts
// Verifies Neon visualizer tuning bounds normalization and gas-tube palette color resolution.

const BASE_THEME: Theme = {
    name: 'Test Theme',
    backgroundColor: '#04060e',
    primaryColor: '#00f5d4',
    secondaryColor: '#67e8f9',
    accentColor: '#ff2a85',
    fontStyle: 'sans',
    fontWeight: 700,
    animationIntensity: 'normal',
};

describe('Neon visualizer tuning normalization', () => {
    it('falls back to DEFAULT_NEON_TUNING for null, primitives, and malformed values', () => {
        expect(normalizeNeonTuning(null)).toEqual(DEFAULT_NEON_TUNING);
        expect(normalizeNeonTuning('invalid')).toEqual(DEFAULT_NEON_TUNING);
        expect(normalizeNeonTuning({
            palette: 'unknown-palette',
            tubeGlow: 'bad',
            pulseIntensity: Infinity,
            laserSpeed: Number.NaN,
            tubeOutline: 'yes',
            laserHorizon: 42,
        })).toEqual(DEFAULT_NEON_TUNING);
    });

    it('clamps numeric parameters to NEON_LIMITS and accepts valid palettes and booleans', () => {
        const result = normalizeNeonTuning({
            palette: 'synthwave',
            tubeGlow: 99,
            pulseIntensity: -4,
            laserSpeed: 1.75,
            tubeOutline: false,
            laserHorizon: false,
        });
        expect(result).toEqual({
            render: DEFAULT_NEON_TUNING.render,
            palette: 'synthwave',
            tubeGlow: NEON_LIMITS.tubeGlow.max,
            pulseIntensity: NEON_LIMITS.pulseIntensity.min,
            laserSpeed: 1.75,
            tubeOutline: false,
            laserHorizon: false,
        });
    });
});

describe('Neon visualizer palette resolution', () => {
    it.each(NEON_PALETTES)('returns complete tube, halo, and laser colors for %s', (palette) => {
        for (const isDaylight of [false, true]) {
            const colors = resolveNeonColors(palette, BASE_THEME, isDaylight);
            expect(colors.bgTop).toBeTruthy();
            expect(colors.primaryTube).toBeTruthy();
            expect(colors.secondaryTube).toBeTruthy();
            expect(colors.coreWhite).toBeTruthy();
            expect(colors.beamLine).toBeTruthy();
        }
    });
});
