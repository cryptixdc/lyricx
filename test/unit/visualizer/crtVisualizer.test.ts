import { describe, expect, it } from 'vitest';
import { resolveCrtColors } from '../../../src/components/visualizer/crt/crtPalette';
import { normalizeCrtTuning } from '../../../src/components/visualizer/crt/tuning';
import {
    CRT_LIMITS,
    CRT_PHOSPHOR_PALETTES,
    DEFAULT_CRT_TUNING,
} from '../../../src/components/visualizer/crt/types';
import type { Theme } from '../../../src/types';

// test/unit/visualizer/crtVisualizer.test.ts
// Verifies Retro CRT tuning bounds normalization and phosphor palette color resolution.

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

describe('Retro CRT tuning normalization', () => {
    it('falls back to DEFAULT_CRT_TUNING for null, primitives, and malformed objects', () => {
        expect(normalizeCrtTuning(null)).toEqual(DEFAULT_CRT_TUNING);
        expect(normalizeCrtTuning('invalid')).toEqual(DEFAULT_CRT_TUNING);
        expect(normalizeCrtTuning({
            palette: 'unknown-phosphor',
            scanlineIntensity: Number.NaN,
            curvature: Number.POSITIVE_INFINITY,
            chromaticAberration: '1',
            glitchReactivity: undefined,
            showBroadcastHud: 'yes',
        })).toEqual(DEFAULT_CRT_TUNING);
    });

    it('clamps numeric parameters to CRT_LIMITS and accepts valid palettes', () => {
        const result = normalizeCrtTuning({
            palette: 'green',
            scanlineIntensity: -3,
            curvature: 99,
            chromaticAberration: 0.75,
            glitchReactivity: 1.5,
            showBroadcastHud: false,
        });
        expect(result).toEqual({
            render: DEFAULT_CRT_TUNING.render,
            palette: 'green',
            scanlineIntensity: CRT_LIMITS.scanlineIntensity.min,
            curvature: CRT_LIMITS.curvature.max,
            chromaticAberration: 0.75,
            glitchReactivity: 1.5,
            showBroadcastHud: false,
        });
    });
});

describe('Retro CRT phosphor palette resolution', () => {
    it.each(CRT_PHOSPHOR_PALETTES)('returns complete hex/rgba phosphor colors for %s in dark and daylight modes', (palette) => {
        for (const isDaylight of [false, true]) {
            const colors = resolveCrtColors(palette, BASE_THEME, isDaylight);
            expect(colors.outerBg).toMatch(/^#/);
            expect(colors.screenBg).toMatch(/^#/);
            expect(colors.phosphorBright).toMatch(/^#/);
            expect(colors.phosphorPrimary).toMatch(/^#/);
            expect(colors.phosphorTrail).toMatch(/^#/);
            expect(colors.hudAccent).toMatch(/^#/);
            expect(colors.hudRec).toMatch(/^#/);
            expect(colors.triadTint).toBeGreaterThan(0);
        }
    });

    it('lifts dark theme colors to legible phosphor brightness', () => {
        const veryDarkTheme: Theme = {
            ...BASE_THEME,
            primaryColor: '#08090c',
            accentColor: '#101218',
        };
        const resolved = resolveCrtColors('theme', veryDarkTheme, false);
        expect(resolved.phosphorPrimary).not.toBe('#08090c');
        expect(resolved.phosphorBright).not.toBe('#08090c');
        expect(resolved.screenBg).toBe('#06080f');
    });
});
