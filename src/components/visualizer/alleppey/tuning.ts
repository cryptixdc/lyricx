import { normalizeLyricRenderOverride } from '../../../utils/lyricRenderQuality';
import { defineVisualizerTuning, modChoice, modNumber, MOD_SWITCH, numberWithin } from '../tuningDefinition';
import {
    ALLEPPEY_LIMITS,
    ALLEPPEY_PALETTES,
    DEFAULT_ALLEPPEY_TUNING,
    type AlleppeyNumberKey,
    type AlleppeyPalette,
    type AlleppeyTuning,
} from './types';

// src/components/visualizer/alleppey/tuning.ts
// Alleppey Backwaters visualizer tuning adapter, normalization, and store registration.

declare module '../tuningDefinition' {
    interface VisualizerTuningSettings {
        alleppeyTuning: AlleppeyTuning;
        handleSetAlleppeyTuning: (patch: Partial<AlleppeyTuning>) => void;
        handleResetAlleppeyTuning: () => void;
    }
}

const isPalette = (value: unknown): value is AlleppeyPalette => (
    typeof value === 'string' && (ALLEPPEY_PALETTES as readonly string[]).includes(value)
);

/** Normalizes stored, imported, or mod-supplied Alleppey Backwaters tuning fields within safe bounds. */
export const normalizeAlleppeyTuning = (stored: unknown): AlleppeyTuning => {
    const values = (stored && typeof stored === 'object' ? stored : {}) as Partial<Record<keyof AlleppeyTuning, unknown>>;
    const base = DEFAULT_ALLEPPEY_TUNING;
    const numbers = Object.fromEntries((Object.keys(ALLEPPEY_LIMITS) as AlleppeyNumberKey[]).map(key => [
        key,
        numberWithin(values[key], base[key], ALLEPPEY_LIMITS[key].min, ALLEPPEY_LIMITS[key].max),
    ])) as Pick<AlleppeyTuning, AlleppeyNumberKey>;
    return {
        render: normalizeLyricRenderOverride(values.render),
        palette: isPalette(values.palette) ? values.palette : base.palette,
        ...numbers,
        backwaterFrame: typeof values.backwaterFrame === 'boolean' ? values.backwaterFrame : base.backwaterFrame,
        showHouseboat: typeof values.showHouseboat === 'boolean' ? values.showHouseboat : base.showHouseboat,
    };
};

export default defineVisualizerTuning<AlleppeyTuning>({
    mode: 'alleppey',
    defaults: DEFAULT_ALLEPPEY_TUNING,
    modKeys: {
        palette: modChoice(ALLEPPEY_PALETTES),
        ...Object.fromEntries(Object.entries(ALLEPPEY_LIMITS).map(([key, { min, max }]) => [key, modNumber(min, max)])),
        backwaterFrame: MOD_SWITCH,
        showHouseboat: MOD_SWITCH,
    },
    settingsKey: 'alleppeyTuning',
    settingsSetterKey: 'handleSetAlleppeyTuning',
    settingsResetterKey: 'handleResetAlleppeyTuning',
    storage: {
        key: 'alleppey_tuning',
        read: normalizeAlleppeyTuning,
        merge: (held, patch) => normalizeAlleppeyTuning({ ...held, ...patch }),
        resetNotice: 'notifications.alleppeyReset',
    },
});
