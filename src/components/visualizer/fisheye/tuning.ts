import { normalizeLyricRenderOverride } from '../../../utils/lyricRenderQuality';
import { defineVisualizerTuning, modChoice, modNumber, MOD_SWITCH, numberWithin } from '../tuningDefinition';
import {
    DEFAULT_FISHEYE_TUNING,
    FISHEYE_LIMITS,
    FISHEYE_PALETTES,
    type FisheyeNumberKey,
    type FisheyePalette,
    type FisheyeTuning,
} from './types';

// src/components/visualizer/fisheye/tuning.ts
// Fisheye TV tuning declaration, persistence normalization, and store extension.

declare module '../tuningDefinition' {
    interface VisualizerTuningSettings {
        fisheyeTuning: FisheyeTuning;
        handleSetFisheyeTuning: (patch: Partial<FisheyeTuning>) => void;
        handleResetFisheyeTuning: () => void;
    }
}

const isPalette = (value: unknown): value is FisheyePalette => (
    typeof value === 'string' && (FISHEYE_PALETTES as readonly string[]).includes(value)
);

/** Normalizes stored or imported Fisheye TV tuning values into valid bounds. */
export const normalizeFisheyeTuning = (stored: unknown): FisheyeTuning => {
    const values = (stored && typeof stored === 'object' ? stored : {}) as Partial<Record<keyof FisheyeTuning, unknown>>;
    const base = DEFAULT_FISHEYE_TUNING;
    const numbers = Object.fromEntries((Object.keys(FISHEYE_LIMITS) as FisheyeNumberKey[]).map(key => [
        key,
        numberWithin(values[key], base[key], FISHEYE_LIMITS[key].min, FISHEYE_LIMITS[key].max),
    ])) as Pick<FisheyeTuning, FisheyeNumberKey>;
    return {
        render: normalizeLyricRenderOverride(values.render),
        palette: isPalette(values.palette) ? values.palette : base.palette,
        ...numbers,
        tvFrame: typeof values.tvFrame === 'boolean' ? values.tvFrame : base.tvFrame,
        showChannelHud: typeof values.showChannelHud === 'boolean' ? values.showChannelHud : base.showChannelHud,
    };
};

export default defineVisualizerTuning<FisheyeTuning>({
    mode: 'fisheye',
    defaults: DEFAULT_FISHEYE_TUNING,
    modKeys: {
        palette: modChoice(FISHEYE_PALETTES),
        ...Object.fromEntries(Object.entries(FISHEYE_LIMITS).map(([key, { min, max }]) => [key, modNumber(min, max)])),
        tvFrame: MOD_SWITCH,
        showChannelHud: MOD_SWITCH,
    },
    settingsKey: 'fisheyeTuning',
    settingsSetterKey: 'handleSetFisheyeTuning',
    settingsResetterKey: 'handleResetFisheyeTuning',
    storage: {
        key: 'fisheye_tuning',
        read: normalizeFisheyeTuning,
        merge: (held, patch) => normalizeFisheyeTuning({ ...held, ...patch }),
        resetNotice: 'notifications.fisheyeReset',
    },
});
