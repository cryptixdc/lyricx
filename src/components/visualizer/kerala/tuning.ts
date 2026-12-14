import { normalizeLyricRenderOverride } from '../../../utils/lyricRenderQuality';
import { defineVisualizerTuning, modChoice, modNumber, MOD_SWITCH, numberWithin } from '../tuningDefinition';
import {
    DEFAULT_KERALA_TUNING,
    KERALA_LIMITS,
    KERALA_PALETTES,
    type KeralaNumberKey,
    type KeralaPalette,
    type KeralaTuning,
} from './types';

// src/components/visualizer/kerala/tuning.ts
// Kerala Munnar visualizer tuning adapter, normalization, and store registration.

declare module '../tuningDefinition' {
    interface VisualizerTuningSettings {
        keralaTuning: KeralaTuning;
        handleSetKeralaTuning: (patch: Partial<KeralaTuning>) => void;
        handleResetKeralaTuning: () => void;
    }
}

const isPalette = (value: unknown): value is KeralaPalette => (
    typeof value === 'string' && (KERALA_PALETTES as readonly string[]).includes(value)
);

/** Normalizes stored, imported, or mod-supplied Kerala Munnar tuning fields within safe bounds. */
export const normalizeKeralaTuning = (stored: unknown): KeralaTuning => {
    const values = (stored && typeof stored === 'object' ? stored : {}) as Partial<Record<keyof KeralaTuning, unknown>>;
    const base = DEFAULT_KERALA_TUNING;
    const numbers = Object.fromEntries((Object.keys(KERALA_LIMITS) as KeralaNumberKey[]).map(key => [
        key,
        numberWithin(values[key], base[key], KERALA_LIMITS[key].min, KERALA_LIMITS[key].max),
    ])) as Pick<KeralaTuning, KeralaNumberKey>;
    return {
        render: normalizeLyricRenderOverride(values.render),
        palette: isPalette(values.palette) ? values.palette : base.palette,
        ...numbers,
        mountainFrame: typeof values.mountainFrame === 'boolean' ? values.mountainFrame : base.mountainFrame,
        showWaterfall: typeof values.showWaterfall === 'boolean' ? values.showWaterfall : base.showWaterfall,
    };
};

export default defineVisualizerTuning<KeralaTuning>({
    mode: 'kerala',
    defaults: DEFAULT_KERALA_TUNING,
    modKeys: {
        palette: modChoice(KERALA_PALETTES),
        ...Object.fromEntries(Object.entries(KERALA_LIMITS).map(([key, { min, max }]) => [key, modNumber(min, max)])),
        mountainFrame: MOD_SWITCH,
        showWaterfall: MOD_SWITCH,
    },
    settingsKey: 'keralaTuning',
    settingsSetterKey: 'handleSetKeralaTuning',
    settingsResetterKey: 'handleResetKeralaTuning',
    storage: {
        key: 'kerala_tuning',
        read: normalizeKeralaTuning,
        merge: (held, patch) => normalizeKeralaTuning({ ...held, ...patch }),
        resetNotice: 'notifications.keralaReset',
    },
});
