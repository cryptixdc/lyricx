import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
    buildBananaPlantGeometry,
    buildCoconutPalmGroup,
    buildDetailedKettuvallamGroup,
    buildKeralaHouseGroup,
    buildKettuvallamGeometry,
    buildLanternBowlGeometry,
    buildMangroveBushGeometry,
    buildShoreBankGeometry,
    buildShoreReedGeometry,
    buildVallamCanoeGroup,
    createBackwaterSkyMaterial,
    createBackwaterWaterMaterial,
} from '../../../src/components/visualizer/alleppey/alleppeyGeometry';
import { prepareAlleppeyLine, wrapWordByGraphemes } from '../../../src/components/visualizer/alleppey/alleppeyLyricPrep';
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
import {
    stepQualityHysteresis,
    type QualityHysteresisState,
} from '../../../src/components/visualizer/alleppey/createAlleppeyThreeRuntime';
import { normalizeAlleppeyTuning } from '../../../src/components/visualizer/alleppey/tuning';
import {
    ALLEPPEY_LIMITS,
    ALLEPPEY_PALETTES,
    DEFAULT_ALLEPPEY_TUNING,
} from '../../../src/components/visualizer/alleppey/types';
import type { Line } from '../../../src/types';

// test/unit/visualizer/alleppeyVisualizer.test.ts
// Verifies Alappuzha Backwaters tuning bounds, legacy migration, presets, 3D assets, shaders,
// physics, FPS hysteresis quality controller, and Malayalam/CJK grapheme-safe lyric prep.

describe('Alappuzha Backwaters tuning normalization & migration', () => {
    it('falls back safely on null or malformed values', () => {
        expect(normalizeAlleppeyTuning(null)).toEqual(DEFAULT_ALLEPPEY_TUNING);
        expect(normalizeAlleppeyTuning({
            palette: 'unknown',
            reflectionIntensity: Infinity,
            waterCalmness: Number.NaN,
            showLyricReflection: 'yes',
            lanternGlow: 'bright',
            cameraDrift: null,
            quality: 'ultra',
            rainAmount: Infinity,
            sky: 'high',
            backwaterFrame: 42,
            showHouseboat: 'yes',
        })).toEqual(DEFAULT_ALLEPPEY_TUNING);
    });

    it('clamps numeric bounds and preserves valid presets, toggles, and quality modes', () => {
        const normalized = normalizeAlleppeyTuning({
            palette: 'lantern',
            reflectionIntensity: 4.0,
            waterCalmness: 1.4,
            showLyricReflection: false,
            lanternGlow: -2,
            cameraDrift: 1.5,
            quality: 'medium',
            rainAmount: 9,
            sky: 0.72,
            textMotion: 5,
            bloom: -1,
            backwaterFrame: false,
            showHouseboat: false,
        });
        expect(normalized).toEqual({
            render: DEFAULT_ALLEPPEY_TUNING.render,
            palette: 'lantern',
            reflectionIntensity: ALLEPPEY_LIMITS.reflectionIntensity.max,
            waterCalmness: 1.4,
            showLyricReflection: false,
            lanternGlow: ALLEPPEY_LIMITS.lanternGlow.min,
            cameraDrift: 1.5,
            quality: 'medium',
            rainAmount: ALLEPPEY_LIMITS.rainAmount.max,
            sky: 0.72,
            textMotion: ALLEPPEY_LIMITS.textMotion.max,
            bloom: ALLEPPEY_LIMITS.bloom.min,
            backwaterFrame: false,
            showHouseboat: false,
        });
    });

    it('migrates legacy palettes and waveMotion cleanly while respecting explicit waterCalmness', () => {
        const migratedEmerald = normalizeAlleppeyTuning({ palette: 'emerald', waveMotion: 1.4 });
        expect(migratedEmerald.palette).toBe('dawn');
        expect(migratedEmerald.waterCalmness).toBeCloseTo(0.6, 5);

        const migratedMidnight = normalizeAlleppeyTuning({ palette: 'midnight', waveMotion: 0.3, waterCalmness: 1.75 });
        expect(migratedMidnight.palette).toBe('lantern');
        expect(migratedMidnight.waterCalmness).toBe(1.75);

        expect(normalizeAlleppeyTuning({ palette: 'theme' }).palette).toBe('goldenHour');
    });
});

describe('Alappuzha Backwaters presets', () => {
    it.each(ALLEPPEY_PALETTES)('returns complete sky, fog, lighting, and water grading for %s', (palette) => {
        for (const isDaylight of [false, true]) {
            const c = resolveAlleppeyColors(palette, isDaylight);
            expect(c.preset).toBe(palette);
            expect(c.skyTop).toBeTruthy();
            expect(c.skyHorizon).toBeTruthy();
            expect(c.frameCss).toBeTruthy();
            expect(c.exposure).toBeGreaterThan(0.8);
            expect(c.fireflyHexes.length).toBeGreaterThanOrEqual(4);
        }
    });
});

describe('Alappuzha Backwaters 3D geometry, shaders, and physics', () => {
    it('builds detailed Kettuvallam, Vallam canoe, Kerala homestead, instanced shoreline flora, and GLSL shaders', () => {
        const hb = buildKettuvallamGeometry();
        expect(hb.getAttribute('position').count).toBeGreaterThan(100);

        const mat = new THREE.MeshBasicMaterial({ color: 0x000000 });
        const detailedBoat = buildDetailedKettuvallamGroup({
            hull: mat,
            thatch: mat,
            woodTrim: mat,
            cabinGlow: mat,
            lampCore: mat,
        });
        expect(detailedBoat.children.length).toBeGreaterThanOrEqual(6);

        const vallam = buildVallamCanoeGroup(mat, mat);
        expect(vallam.children.length).toBe(2);

        const house = buildKeralaHouseGroup({ wall: mat, roof: mat, wood: mat, windowGlow: mat });
        expect(house.children.length).toBeGreaterThanOrEqual(8);

        const palm = buildCoconutPalmGroup(mat, 1, 10, 0.5);
        expect(palm.children.length).toBeGreaterThanOrEqual(2);

        const banana = buildBananaPlantGeometry();
        const mangrove = buildMangroveBushGeometry();
        const reed = buildShoreReedGeometry();
        const bank = buildShoreBankGeometry(-1, BACKWATER_SURFACE_Y);
        const bowl = buildLanternBowlGeometry();
        expect(banana.getAttribute('position').count).toBeGreaterThan(30);
        expect(mangrove.getAttribute('position').count).toBeGreaterThan(30);
        expect(reed.getAttribute('position').count).toBeGreaterThan(18);
        expect(bank.getAttribute('position').count).toBeGreaterThan(100);
        expect(bowl.getAttribute('position').count).toBeGreaterThan(12);

        const skyMat = createBackwaterSkyMaterial();
        const waterMat = createBackwaterWaterMaterial(new THREE.Texture());
        expect(skyMat.uniforms.uCloudOpacity).toBeDefined();
        expect(waterMat.uniforms.uRipples.value).toHaveLength(10);
        expect(waterMat.uniforms.uShowLyricReflection.value).toBe(1);
        expect(waterMat.uniforms.uSeeThrough.value).toBe(0);

        hb.dispose();
        banana.dispose();
        mangrove.dispose();
        reed.dispose();
        bank.dispose();
        bowl.dispose();
        mat.dispose();
        skyMat.dispose();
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

    it('steps auto quality with hysteresis and honors manual quality locks', () => {
        const state: QualityHysteresisState = { tier: 2, avgFrameMs: 16.6, cooldownSec: 0 };
        expect(stepQualityHysteresis(state, 'low', 10, 0.016)).toBe(0);
        expect(stepQualityHysteresis(state, 'high', 45, 0.016)).toBe(2);

        state.tier = 2;
        state.avgFrameMs = 16.6;
        state.cooldownSec = 0;
        for (let i = 0; i < 60; i += 1) {
            stepQualityHysteresis(state, 'auto', 36, 0.036);
        }
        expect(state.tier).toBeLessThan(2);
    });
});

describe('Alappuzha Backwaters Malayalam & CJK grapheme integrity', () => {
    it('preserves Malayalam conjuncts, chillus, and vowel signs across tokenization and wrapping', () => {
        const line: Line = {
            startTime: 1,
            endTime: 6,
            fullText: 'ആലപ്പുഴ കായലിൽ നക്ഷത്രങ്ങൾ നീന്തുന്നു',
            words: [],
        };
        const prepared = prepareAlleppeyLine(line);
        expect(prepared).not.toBeNull();
        expect(prepared!.tokens.map(t => t.text)).toEqual([
            'ആലപ്പുഴ',
            'കായലിൽ',
            'നക്ഷത്രങ്ങൾ',
            'നീന്തുന്നു',
        ]);

        // Wrapping must never leave orphaned virama (്) or vowel sign fragments
        const wrapped = wrapWordByGraphemes('നക്ഷത്രങ്ങൾ', candidate => candidate.length * 40, 120);
        expect(wrapped.join('')).toBe('നക്ഷത്രങ്ങൾ');
        for (const piece of wrapped) {
            expect(piece).not.toMatch(/^[\u0d3e-\u0d4d\u0d57]/);
        }
    });

    it('groups sticky English contractions and CJK words via cjkSemanticLayout when timed words exist', () => {
        const line: Line = {
            startTime: 1,
            endTime: 4,
            fullText: 'It’s calm',
            words: [
                { text: 'It', startTime: 1, endTime: 1.5 },
                { text: '’', startTime: 1.5, endTime: 1.7 },
                { text: 's', startTime: 1.7, endTime: 2.2 },
                { text: 'calm', startTime: 2.3, endTime: 3.8 },
            ],
        };
        const prepared = prepareAlleppeyLine(line);
        expect(prepared?.tokens.map(t => t.text)).toEqual(['It’s', 'calm']);
        expect(prepared?.tokens.map(t => t.spaceBefore)).toEqual([false, true]);

        const cjkLine: Line = {
            startTime: 1,
            endTime: 4,
            fullText: '世界。',
            words: [
                { text: '世', startTime: 1, endTime: 2 },
                { text: '界', startTime: 2, endTime: 3 },
                { text: '。', startTime: 3, endTime: 4 },
            ],
        };
        const preparedCjk = prepareAlleppeyLine(cjkLine);
        expect(preparedCjk?.tokens.map(t => t.text)).toEqual(['世', '界', '。']);
        expect(preparedCjk?.tokens.every(t => !t.spaceBefore)).toBe(true);
    });
});
