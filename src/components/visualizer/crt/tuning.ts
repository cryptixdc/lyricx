import { normalizeLyricRenderOverride } from '../../../utils/lyricRenderQuality';
import { defineVisualizerTuning, modChoice, modNumber, MOD_SWITCH, numberWithin } from '../tuningDefinition';
import {
    CRT_LIMITS,
    CRT_PHOSPHOR_PALETTES,
    DEFAULT_CRT_TUNING,
    type CrtNumberKey,
    type CrtPhosphorPalette,
    type CrtTuning,
} from './types';

// src/components/visualizer/crt/tuning.ts
// Retro CRT tuning declaration, persistence normalization, and store extension.

declare module '../tuningDefinition' {
    interface VisualizerTuningSettings {
        crtTuning: CrtTuning;
        handleSetCrtTuning: (patch: Partial<CrtTuning>) => void;
        handleResetCrtTuning: () => void;
    }
}

const isPalette = (value: unknown): value is CrtPhosphorPalette => (
    typeof value === 'string' && (CRT_PHOSPHOR_PALETTES as readonly string[]).includes(value)
);

/** Normalizes stored or imported CRT tuning values into valid bounds. */
export const normalizeCrtTuning = (stored: unknown): CrtTuning => {
    const values = (stored && typeof stored === 'object' ? stored : {}) as Partial<Record<keyof CrtTuning, unknown>>;
    const base = DEFAULT_CRT_TUNING;
    const numbers = Object.fromEntries((Object.keys(CRT_LIMITS) as CrtNumberKey[]).map(key => [
        key,
        numberWithin(values[key], base[key], CRT_LIMITS[key].min, CRT_LIMITS[key].max),
    ])) as Pick<CrtTuning, CrtNumberKey>;
    return {
        render: normalizeLyricRenderOverride(values.render),
        palette: isPalette(values.palette) ? values.palette : base.palette,
        ...numbers,
        showBroadcastHud: typeof values.showBroadcastHud === 'boolean' ? values.showBroadcastHud : base.showBroadcastHud,
    };
};

export default defineVisualizerTuning<CrtTuning>({
    mode: 'crt',
    defaults: DEFAULT_CRT_TUNING,
    modKeys: {
        palette: modChoice(CRT_PHOSPHOR_PALETTES),
        ...Object.fromEntries(Object.entries(CRT_LIMITS).map(([key, { min, max }]) => [key, modNumber(min, max)])),
        showBroadcastHud: MOD_SWITCH,
    },
    settingsKey: 'crtTuning',
    settingsSetterKey: 'handleSetCrtTuning',
    settingsResetterKey: 'handleResetCrtTuning',
    storage: {
        key: 'crt_tuning',
        read: normalizeCrtTuning,
        merge: (held, patch) => normalizeCrtTuning({ ...held, ...patch }),
        resetNotice: 'notifications.crtReset',
    },
});
