import { describe, expect, it } from 'vitest';
import { resolveKeralaColors } from '../../../src/components/visualizer/kerala/keralaPalette';
import {
    compileKeralaMunnarShow,
    normalizeKeralaAudio,
    prepareKeralaLine,
    sampleMunnarMote,
    sampleMunnarRiseTrail,
} from '../../../src/components/visualizer/kerala/keralaSceneModel';
import {
    createFireflySwarm,
    createKurinjiHeroSwarm,
    createShootingStars,
    stepFireflies,
    stepKurinjiSwarm,
    stepShootingStars,
    stepSpring,
} from '../../../src/components/visualizer/kerala/keralaPhysics';
import {
    buildMunnarRidgeGeometry,
    buildWaterfallCascadeGeometry,
    createNeelakurinjiFlowerGeometry,
    createWireStarGeometry,
} from '../../../src/components/visualizer/kerala/keralaThreeGeometry';
import { normalizeKeralaTuning } from '../../../src/components/visualizer/kerala/tuning';
import {
    DEFAULT_KERALA_TUNING,
    KERALA_LIMITS,
    KERALA_PALETTES,
} from '../../../src/components/visualizer/kerala/types';
import type { Line, Theme } from '../../../src/types';

// test/unit/visualizer/keralaVisualizer.test.ts
// Verifies Kerala Munnar visualizer tuning bounds, seasonal palettes, closed-form mist/blossom math & text prep.

const BASE_THEME: Theme = {
    name: 'Munnar Test',
    backgroundColor: '#031712',
    primaryColor: '#34d399',
    secondaryColor: '#6ee7b7',
    accentColor: '#a78bfa',
    fontStyle: 'sans',
    fontWeight: 700,
    animationIntensity: 'normal',
};

describe('Kerala Munnar visualizer tuning normalization', () => {
    it('falls back cleanly on null, primitives, and invalid field types', () => {
        expect(normalizeKeralaTuning(null)).toEqual(DEFAULT_KERALA_TUNING);
        expect(normalizeKeralaTuning('bad')).toEqual(DEFAULT_KERALA_TUNING);
        expect(normalizeKeralaTuning({
            palette: 'not-a-palette',
            fireflyAmount: Infinity,
            mistDensity: Number.NaN,
            breezeSway: 'fast',
            sky: 'high',
            mountainFrame: 123,
            showWaterfall: 'yes',
        })).toEqual(DEFAULT_KERALA_TUNING);
    });

    it('clamps numeric bounds and preserves valid Munnar palettes & booleans', () => {
        const normalized = normalizeKeralaTuning({
            palette: 'neelakurinji',
            fireflyAmount: 9,
            mistDensity: -2,
            breezeSway: 1.5,
            sky: 0.75,
            textMotion: 4,
            bloom: -1,
            mountainFrame: false,
            showWaterfall: false,
        });
        expect(normalized).toEqual({
            render: DEFAULT_KERALA_TUNING.render,
            palette: 'neelakurinji',
            fireflyAmount: KERALA_LIMITS.fireflyAmount.max,
            mistDensity: KERALA_LIMITS.mistDensity.min,
            breezeSway: 1.5,
            sky: 0.75,
            textMotion: KERALA_LIMITS.textMotion.max,
            bloom: KERALA_LIMITS.bloom.min,
            mountainFrame: false,
            showWaterfall: false,
        });
    });
});

describe('Kerala Munnar seasonal palette resolution', () => {
    it.each(KERALA_PALETTES)('returns complete sky stops, tea hills, mist, and blossom colors for %s', (palette) => {
        for (const isDaylight of [false, true]) {
            const colors = resolveKeralaColors(palette, BASE_THEME, isDaylight);
            expect(colors.skyTop).toBeTruthy();
            expect(colors.skyHorizon).toBeTruthy();
            expect(colors.frameCss).toBeTruthy();
            expect(colors.fireflyHexes.length).toBeGreaterThanOrEqual(4);
            expect(colors.petalHexes.length).toBeGreaterThanOrEqual(3);
        }
    });
});

describe('Kerala Munnar deterministic mist, blossoms & Malayalam/CJK text prep', () => {
    it('compiles bit-identical Munnar valley shows and seek trajectories for the same seed and lyrics', () => {
        const lines: Line[] = [
            { startTime: 1, endTime: 4, fullText: 'മൂന്നാർ മലനിര നീലക്കുറിഞ്ഞി', words: [] },
            { startTime: 5, endTime: 8, fullText: '霧茶山', words: [] },
        ];
        const showA = compileKeralaMunnarShow(lines, 'seed-munnar-1');
        const showB = compileKeralaMunnarShow(lines, 'seed-munnar-1');

        expect(showA.blooms.length).toBe(showB.blooms.length);
        expect(showA.mists).toEqual(showB.mists);
        expect(showA.blooms[0]).toEqual(showB.blooms[0]);

        const bloom = showA.blooms[0]!;
        const mote = bloom.motes[0]!;
        const sample1 = sampleMunnarMote(mote, 640, 260, 720, 0.55);
        const sample2 = sampleMunnarMote(mote, 640, 260, 720, 0.55);
        expect(sample1).toEqual(sample2);
        expect(sample1.alpha).toBeGreaterThan(0);

        expect(sampleMunnarMote(mote, 640, 260, 720, mote.life + 1).alpha).toBe(0);
        expect(sampleMunnarRiseTrail(bloom, 1280, 720, bloom.riseAt + 0.15)).not.toBeNull();
        expect(sampleMunnarRiseTrail(bloom, 1280, 720, bloom.at + 0.1)).toBeNull();
    });

    it('normalizes both 0..1 and 0..255 audio inputs safely', () => {
        expect(normalizeKeralaAudio(0.45)).toBeCloseTo(0.45);
        expect(normalizeKeralaAudio(1, true)).toBeCloseTo(1 / 255);
        expect(normalizeKeralaAudio(255)).toBe(1);
        expect(normalizeKeralaAudio(127.5)).toBeCloseTo(0.5);
        expect(normalizeKeralaAudio(-5)).toBe(0);
        expect(normalizeKeralaAudio(Number.NaN)).toBe(0);
    });

    it('segments Malayalam words, CJK characters, and word-timed tokens with join spaces', () => {
        const mlLine = prepareKeralaLine({ startTime: 0, endTime: 3, fullText: 'മൂന്നാർ മഞ്ഞ്', words: [] });
        expect(mlLine?.tokens.map(tok => ({ text: tok.text, spaceBefore: tok.spaceBefore }))).toEqual([
            { text: 'മൂന്നാർ', spaceBefore: false },
            { text: 'മഞ്ഞ്', spaceBefore: true },
        ]);

        const jaLine = prepareKeralaLine({ startTime: 0, endTime: 2, fullText: '茶山霧', words: [] });
        expect(jaLine?.tokens.map(tok => ({ text: tok.text, spaceBefore: tok.spaceBefore }))).toEqual([
            { text: '茶', spaceBefore: false },
            { text: '山', spaceBefore: false },
            { text: '霧', spaceBefore: false },
        ]);

        const timedWords = prepareKeralaLine({
            startTime: 0,
            endTime: 2,
            fullText: 'Weave that mist, Munnar',
            words: [
                { text: 'Weave', startTime: 0, endTime: 0.4 },
                { text: 'that', startTime: 0.4, endTime: 0.8 },
                { text: 'mist,', startTime: 0.8, endTime: 1.4 },
                { text: 'Munnar', startTime: 1.4, endTime: 2 },
            ],
        });
        expect(timedWords?.tokens.map(tok => ({ text: tok.text, spaceBefore: tok.spaceBefore }))).toEqual([
            { text: 'Weave', spaceBefore: false },
            { text: 'that', spaceBefore: true },
            { text: 'mist,', spaceBefore: true },
            { text: 'Munnar', spaceBefore: true },
        ]);
    });

    it('advances 3D firefly, Neelakurinji blossom, and damped spring physics deterministically', () => {
        const sp = { x: 0, v: 0 };
        for (let i = 0; i < 60; i += 1) stepSpring(sp, 1, 180, 16, 1 / 60);
        expect(sp.x).toBeGreaterThan(0.9);

        const fireflies = createFireflySwarm('munnar-3d-seed', 24);
        const kurinji = createKurinjiHeroSwarm('munnar-3d-seed', 12);
        const f0 = { ...fireflies[0]! };
        const k0 = { ...kurinji[0]! };
        stepFireflies(fireflies, 1.5, 0.016, 0.6, 0.4);
        stepKurinjiSwarm(kurinji, 1.5, 0.016, 0.6, 0.4);
        expect(fireflies[0]!.x).not.toBe(f0.x);
        expect(kurinji[0]!.ry).not.toBe(k0.ry);

        // Non-finite or oversized dt must never poison spring or swarm coordinates
        const badSpring = { x: Number.NaN, v: Number.NaN };
        expect(stepSpring(badSpring, 2, 180, 16, 10)).toBe(2);
        stepFireflies(fireflies, 2, Number.NaN, 0.5, 0.2);
        stepKurinjiSwarm(kurinji, 2, Number.NaN, 0.5, 0.2);
        expect(Number.isFinite(fireflies[0]!.x)).toBe(true);
        expect(Number.isFinite(kurinji[0]!.ry)).toBe(true);

        const shooting = createShootingStars('munnar-3d-seed', 6);
        const sx0 = shooting[0]!.x;
        stepShootingStars(shooting, 0.016, 0.5);
        expect(shooting[0]!.x).not.toBe(sx0);
    });

    it('builds valid 3D Three.js meshes for hills, 5-petal Neelakurinji flowers, waterfall & wire stars', () => {
        const { terrain, contours } = buildMunnarRidgeGeometry({
            width: 80,
            depthSpan: 12,
            baseY: -4,
            bottomY: -20,
            ampY: 3,
            freqA: 2.5,
            freqB: 5.0,
            phase: 1,
            terraceRows: 3,
        });
        expect(terrain.getAttribute('position').count).toBeGreaterThan(100);
        expect(terrain.getIndex()?.count).toBeGreaterThan(100);
        expect(contours.getAttribute('position').count).toBeGreaterThan(50);

        const kurinji = createNeelakurinjiFlowerGeometry();
        expect(kurinji.getAttribute('position').count).toBeGreaterThan(150);
        expect(kurinji.getAttribute('color').count).toBe(kurinji.getAttribute('position').count);

        const wf = buildWaterfallCascadeGeometry();
        expect(wf.getAttribute('position').count).toBeGreaterThan(40);

        const wireStar = createWireStarGeometry(1);
        expect(wireStar.getAttribute('position').count).toBe(10);

        terrain.dispose();
        contours.dispose();
        kurinji.dispose();
        wf.dispose();
        wireStar.dispose();
    });
});
