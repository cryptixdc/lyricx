import { normalizeLyricRenderOverride } from '../../../utils/lyricRenderQuality';
import { defineVisualizerTuning, modChoice, modNumber, MOD_SWITCH, numberWithin } from '../tuningDefinition';
import {
    DEFAULT_NEON_TUNING,
    NEON_LIMITS,
    NEON_PALETTES,
    type NeonNumberKey,
    type NeonPalette,
    type NeonTuning,
} from './types';

// src/components/visualizer/neon/tuning.ts
// Neon visualizer tuning declaration, persistence normalization, and store extension.

declare module '../tuningDefinition' {
    interface VisualizerTuningSettings {
        neonTuning: NeonTuning;
        handleSetNeonTuning: (patch: Partial<NeonTuning>) => void;
        handleResetNeonTuning: () => void;
    }
}

const isPalette = (value: unknown): value is NeonPalette => (
    typeof value === 'string' && (NEON_PALETTES as readonly string[]).includes(value)
);

/** Normalizes stored or imported Neon visualizer tuning values into valid bounds. */
export const normalizeNeonTuning = (stored: unknown): NeonTuning => {
    const values = (stored && typeof stored === 'object' ? stored : {}) as Partial<Record<keyof NeonTuning, unknown>>;
    const base = DEFAULT_NEON_TUNING;
    const numbers = Object.fromEntries((Object.keys(NEON_LIMITS) as NeonNumberKey[]).map(key => [
        key,
        numberWithin(values[key], base[key], NEON_LIMITS[key].min, NEON_LIMITS[key].max),
    ])) as Pick<NeonTuning, NeonNumberKey>;
    return {
        render: normalizeLyricRenderOverride(values.render),
        palette: isPalette(values.palette) ? values.palette : base.palette,
        ...numbers,
        tubeOutline: typeof values.tubeOutline === 'boolean' ? values.tubeOutline : base.tubeOutline,
        laserHorizon: typeof values.laserHorizon === 'boolean' ? values.laserHorizon : base.laserHorizon,
    };
};

export default defineVisualizerTuning<NeonTuning>({
    mode: 'neon',
    defaults: DEFAULT_NEON_TUNING,
    modKeys: {
        palette: modChoice(NEON_PALETTES),
        ...Object.fromEntries(Object.entries(NEON_LIMITS).map(([key, { min, max }]) => [key, modNumber(min, max)])),
        tubeOutline: MOD_SWITCH,
        laserHorizon: MOD_SWITCH,
    },
    settingsKey: 'neonTuning',
    settingsSetterKey: 'handleSetNeonTuning',
    settingsResetterKey: 'handleResetNeonTuning',
    storage: {
        key: 'neon_tuning',
        read: normalizeNeonTuning,
        merge: (held, patch) => normalizeNeonTuning({ ...held, ...patch }),
        resetNotice: 'notifications.neonReset',
    },
});
