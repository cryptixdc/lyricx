import { describe, expect, it } from 'vitest';
import {
    computeLissajousOrbit,
    DEFAULT_AOD_CONFIG,
    isAodScreenActive,
    normalizeAodConfig,
    shouldAutoEnterAod,
} from '../../../src/mobile/aod/aodModel';

// test/unit/mobile/aodModel.test.ts
// Verifies OLED Always-On Display configuration normalization, Lissajous burn-in drift bounds,
// proximity pocket blackout, and charging/battery auto-trigger rules.

describe('OLED AOD model & burn-in orbit', () => {
    it('normalizes malformed AOD configs safely to bounds', () => {
        expect(normalizeAodConfig(null)).toEqual(DEFAULT_AOD_CONFIG);
        const normalized = normalizeAodConfig({
            face: 'invalid',
            brightness: 5,
            orbitIntervalSec: 1,
            batteryCutoffPct: 99,
            autoOnCharging: true,
            pocketShield: false,
        });
        expect(normalized.face).toBe(DEFAULT_AOD_CONFIG.face);
        expect(normalized.brightness).toBe(0.45);
        expect(normalized.orbitIntervalSec).toBe(15);
        expect(normalized.batteryCutoffPct).toBe(40);
        expect(normalized.autoOnCharging).toBe(true);
        expect(normalized.pocketShield).toBe(false);
    });

    it('keeps Lissajous anti-burn-in pixel orbit within configured amplitude bounds', () => {
        for (let step = 0; step < 32; step += 1) {
            const { x, y } = computeLissajousOrbit(step, 6, 5);
            expect(Math.abs(x)).toBeLessThanOrEqual(6);
            expect(Math.abs(y)).toBeLessThanOrEqual(5);
            expect(Number.isInteger(x)).toBe(true);
            expect(Number.isInteger(y)).toBe(true);
        }
        // Step 4 reaches non-zero displacement, verifying actual pixel movement across intervals
        const shifted = computeLissajousOrbit(4, 6, 5);
        expect(shifted).not.toEqual({ x: 0, y: 0 });
    });

    it('enforces pocket proximity shield and battery cutoff safeguards', () => {
        const cfg = { ...DEFAULT_AOD_CONFIG, pocketShield: true, batteryCutoffPct: 15, autoOnCharging: true };
        expect(isAodScreenActive(false, cfg, false, { levelPct: 80, charging: false })).toBe(false);
        expect(isAodScreenActive(true, cfg, true, { levelPct: 80, charging: true })).toBe(false);
        expect(isAodScreenActive(true, cfg, false, { levelPct: 14, charging: false })).toBe(false);
        expect(isAodScreenActive(true, cfg, false, { levelPct: 14, charging: true })).toBe(true);

        expect(shouldAutoEnterAod(cfg, { levelPct: 50, charging: false })).toBe(false);
        expect(shouldAutoEnterAod(cfg, { levelPct: 50, charging: true })).toBe(true);
    });
});
