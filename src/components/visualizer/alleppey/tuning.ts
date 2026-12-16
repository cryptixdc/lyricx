import { normalizeLyricRenderOverride } from '../../../utils/lyricRenderQuality';
import { defineVisualizerTuning, modChoice, modNumber, MOD_SWITCH, numberWithin } from '../tuningDefinition';
import {
    ALLEPPEY_LIMITS,
    ALLEPPEY_PALETTES,
    ALLEPPEY_QUALITY_LEVELS,
    DEFAULT_ALLEPPEY_TUNING,
    type AlleppeyNumberKey,
    type AlleppeyPalette,
    type AlleppeyQuality,
    type AlleppeyTuning,
} from './types';

// src/components/visualizer/alleppey/tuning.ts
// Alappuzha Backwaters visualizer tuning adapter, legacy migration, normalization, and store registration.

declare module '../tuningDefinition' {
    interface VisualizerTuningSettings {
        alleppeyTuning: AlleppeyTuning;
        handleSetAlleppeyTuning: (patch: Partial<AlleppeyTuning>) => void;
        handleResetAlleppeyTuning: () => void;
    }
}

const LEGACY_PALETTE_MAP: Record<string, AlleppeyPalette> = {
    emerald: 'dawn',
    midnight: 'lantern',
    theme: 'goldenHour',
};

const resolvePalette = (value: unknown, fallback: AlleppeyPalette): AlleppeyPalette => {
    if (typeof value !== 'string') return fallback;
    if ((ALLEPPEY_PALETTES as readonly string[]).includes(value)) {
        return value as AlleppeyPalette;
    }
    return LEGACY_PALETTE_MAP[value] ?? fallback;
};

const isQuality = (value: unknown): value is AlleppeyQuality => (
    typeof value === 'string' && (ALLEPPEY_QUALITY_LEVELS as readonly string[]).includes(value)
);

/** Normalizes stored, imported, or mod-supplied Alappuzha Backwaters tuning fields with legacy migration. */
export const normalizeAlleppeyTuning = (stored: unknown): AlleppeyTuning => {
    const values = (stored && typeof stored === 'object' ? stored : {}) as Partial<Record<keyof AlleppeyTuning, unknown>> & {
        waveMotion?: unknown;
    };
    const base = DEFAULT_ALLEPPEY_TUNING;
    const numbers = Object.fromEntries((Object.keys(ALLEPPEY_LIMITS) as AlleppeyNumberKey[]).map(key => [
        key,
        numberWithin(values[key], base[key], ALLEPPEY_LIMITS[key].min, ALLEPPEY_LIMITS[key].max),
    ])) as Pick<AlleppeyTuning, AlleppeyNumberKey>;

    // Migrate legacy waveMotion (higher = rougher water) into waterCalmness when waterCalmness was absent.
    if (values.waterCalmness === undefined && typeof values.waveMotion === 'number' && Number.isFinite(values.waveMotion)) {
        const legacyWave = Math.max(0, Math.min(2, values.waveMotion));
        numbers.waterCalmness = numberWithin(
            2 - legacyWave,
            base.waterCalmness,
            ALLEPPEY_LIMITS.waterCalmness.min,
            ALLEPPEY_LIMITS.waterCalmness.max,
        );
    }

    return {
        render: normalizeLyricRenderOverride(values.render),
        palette: resolvePalette(values.palette, base.palette),
        ...numbers,
        showLyricReflection: typeof values.showLyricReflection === 'boolean'
            ? values.showLyricReflection
            : base.showLyricReflection,
        quality: isQuality(values.quality) ? values.quality : base.quality,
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
        showLyricReflection: MOD_SWITCH,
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
