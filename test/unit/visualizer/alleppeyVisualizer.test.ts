import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
    buildCoconutPalmGroup,
    buildKettuvallamGeometry,
    buildLanternBowlGeometry,
    createBackwaterWaterMaterial,
} from '../../../src/components/visualizer/alleppey/alleppeyGeometry';
import { resolveAlleppeyColors } from '../../../src/components/visualizer/alleppey/alleppeyPalette';
import {
    BACKWATER_SURFACE_Y,
    createBackwaterFireflies,
    createFloatingLanterns,
    createRainSwarm,
    createRipplePool,
    evaluateLagoonWaveY,
    spawnWaterRipple,
    stepBackwaterSimulation,
} from '../../../src/components/visualizer/alleppey/alleppeyPhysics';
import { normalizeAlleppeyTuning } from '../../../src/components/visualizer/alleppey/tuning';
import {
    ALLEPPEY_LIMITS,
    ALLEPPEY_PALETTES,
    DEFAULT_ALLEPPEY_TUNING,
} from '../../../src/components/visualizer/alleppey/types';
import type { Theme } from '../../../src/types';

// test/unit/visualizer/alleppeyVisualizer.test.ts
// Verifies Alleppey Backwaters tuning bounds, palettes, planar water reflection geometry, and buoyancy physics.

const BASE_THEME: Theme = {
    name: 'Alleppey Test',
    backgroundColor: '#02100c',
    primaryColor: '#34d399',
    secondaryColor: '#6ee7b7',
    accentColor: '#fde68a',
    fontStyle: 'sans',
    fontWeight: 700,
    animationIntensity: 'normal',
};

describe('Alleppey Backwaters tuning normalization', () => {
    it('falls back safely on null or malformed values', () => {
        expect(normalizeAlleppeyTuning(null)).toEqual(DEFAULT_ALLEPPEY_TUNING);
        expect(normalizeAlleppeyTuning({
            palette: 'unknown',
            rainAmount: Infinity,
            lanternGlow: Number.NaN,
            waveMotion: 'fast',
            sky: 'high',
            backwaterFrame: 42,
            showHouseboat: 'yes',
        })).toEqual(DEFAULT_ALLEPPEY_TUNING);
    });

    it('clamps numeric bounds and preserves valid palettes and toggles', () => {
        const normalized = normalizeAlleppeyTuning({
            palette: 'lantern',
            rainAmount: 9,
            lanternGlow: -2,
            waveMotion: 1.4,
            sky: 0.72,
            textMotion: 5,
            bloom: -1,
            backwaterFrame: false,
            showHouseboat: false,
        });
        expect(normalized).toEqual({
            render: DEFAULT_ALLEPPEY_TUNING.render,
            palette: 'lantern',
            rainAmount: ALLEPPEY_LIMITS.rainAmount.max,
            lanternGlow: ALLEPPEY_LIMITS.lanternGlow.min,
            waveMotion: 1.4,
            sky: 0.72,
            textMotion: ALLEPPEY_LIMITS.textMotion.max,
            bloom: ALLEPPEY_LIMITS.bloom.min,
            backwaterFrame: false,
            showHouseboat: false,
        });
    });
});

describe('Alleppey Backwaters palette resolution', () => {
    it.each(ALLEPPEY_PALETTES)('returns complete sky, lagoon water tint, and firefly colors for %s', (palette) => {
        for (const isDaylight of [false, true]) {
            const c = resolveAlleppeyColors(palette, BASE_THEME, isDaylight);
            expect(c.skyTop).toBeTruthy();
            expect(c.skyHorizon).toBeTruthy();
            expect(c.frameCss).toBeTruthy();
            expect(c.fireflyHexes.length).toBeGreaterThanOrEqual(4);
        }
    });
});

describe('Alleppey Backwaters 3D geometry and physics', () => {
    it('builds Kettuvallam houseboat, coconut palm silhouettes, lantern bowl, and reflection shader', () => {
        const hb = buildKettuvallamGeometry();
        expect(hb.getAttribute('position').count).toBeGreaterThan(100);
        const mat = new THREE.MeshBasicMaterial({ color: 0x000000 });
        const palm = buildCoconutPalmGroup(mat, 1, 10);
        expect(palm.children.length).toBeGreaterThanOrEqual(2);
        const bowl = buildLanternBowlGeometry();
        expect(bowl.getAttribute('position').count).toBeGreaterThan(12);
        const waterMat = createBackwaterWaterMaterial(new THREE.Texture());
        expect(waterMat.uniforms.uRipples.value).toHaveLength(10);
        hb.dispose();
        bowl.dispose();
        mat.dispose();
        waterMat.dispose();
    });

    it('advances bass-triggered ripples, buoyant lanterns, houseboat drift, and fireflies smoothly', () => {
        const rain = createRainSwarm('seed-alleppey', 40);
        const ripples = createRipplePool();
        const lanterns = createFloatingLanterns('seed-alleppey', 12);
        const fireflies = createBackwaterFireflies('seed-alleppey', 60);
        const houseboat = { x: -10, z: -20, speed: 0.8, bobPhase: 0, pitch: 0, roll: 0, y: BACKWATER_SURFACE_Y };

        const startX = houseboat.x;
        const baseY = evaluateLagoonWaveY(2, -5, 1.2, 0.8);
        expect(Math.abs(baseY - BACKWATER_SURFACE_Y)).toBeLessThan(0.5);

        spawnWaterRipple(ripples, 1.5, -4, 1.1, 2.4);
        expect(ripples.some(r => r.age === 0 && r.strength > 1)).toBe(true);

        for (let step = 0; step < 25; step += 1) {
            stepBackwaterSimulation({
                rain,
                ripples,
                lanterns,
                fireflies,
                houseboat,
                timeSec: step * 0.03,
                dt: 0.03,
                rainAmount: 1.2,
                waveMotion: 1.0,
                bass: step === 5 ? 0.9 : 0.25,
                bassTriggered: step === 5,
            });
        }
        expect(houseboat.x).toBeGreaterThan(startX);
        expect(lanterns.every(l => Number.isFinite(l.y) && Number.isFinite(l.tiltZ))).toBe(true);
        expect(fireflies.every(f => Number.isFinite(f.x) && f.y >= BACKWATER_SURFACE_Y)).toBe(true);
    });
});
