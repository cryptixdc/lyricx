import { getStoredString, setStoredString } from '../../stores/storagePrimitives';

// src/mobile/aod/aodModel.ts
// Pure OLED Always-On Display state model, burn-in Lissajous orbit math, and automation triggers.

export type AodFace = 'crt' | 'oled' | 'orbit';

export interface AodConfig {
    face: AodFace;
    /** Target AMOLED brightness floor during AOD (0.01..0.45). */
    brightness: number;
    /** Anti-burn-in pixel shift cadence in seconds (15..120). */
    orbitIntervalSec: number;
    /** Automatically launch AOD while plugged into power during playback. */
    autoOnCharging: boolean;
    /** Automatically black out screen when proximity sensor detects pocket or face-down. */
    pocketShield: boolean;
    /** Exit or block AOD when battery drops below this percentage while unplugged. */
    batteryCutoffPct: number;
    /** Allow AOD to render above lockscreen (`setShowWhenLocked`). */
    showOverLockscreen: boolean;
}

export interface AodBatteryState {
    levelPct: number;
    charging: boolean;
}

export interface AodPixelOffset {
    x: number;
    y: number;
}

export const AOD_CONFIG_STORAGE_KEY = 'lyricx_mobile_aod_config_v1';

export const DEFAULT_AOD_CONFIG: AodConfig = {
    face: 'crt',
    brightness: 0.14,
    orbitIntervalSec: 45,
    autoOnCharging: false,
    pocketShield: true,
    batteryCutoffPct: 15,
    showOverLockscreen: true,
};

const VALID_FACES = new Set<AodFace>(['crt', 'oled', 'orbit']);

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export const normalizeAodConfig = (raw: unknown): AodConfig => {
    const data = (raw && typeof raw === 'object' ? raw : {}) as Partial<AodConfig>;
    const face: AodFace = typeof data.face === 'string' && VALID_FACES.has(data.face as AodFace)
        ? (data.face as AodFace)
        : DEFAULT_AOD_CONFIG.face;
    const brightness = typeof data.brightness === 'number' && Number.isFinite(data.brightness)
        ? clamp(data.brightness, 0.01, 0.45)
        : DEFAULT_AOD_CONFIG.brightness;
    const orbitIntervalSec = typeof data.orbitIntervalSec === 'number' && Number.isFinite(data.orbitIntervalSec)
        ? Math.round(clamp(data.orbitIntervalSec, 15, 120))
        : DEFAULT_AOD_CONFIG.orbitIntervalSec;
    const batteryCutoffPct = typeof data.batteryCutoffPct === 'number' && Number.isFinite(data.batteryCutoffPct)
        ? Math.round(clamp(data.batteryCutoffPct, 5, 40))
        : DEFAULT_AOD_CONFIG.batteryCutoffPct;
    return {
        face,
        brightness,
        orbitIntervalSec,
        autoOnCharging: typeof data.autoOnCharging === 'boolean' ? data.autoOnCharging : DEFAULT_AOD_CONFIG.autoOnCharging,
        pocketShield: typeof data.pocketShield === 'boolean' ? data.pocketShield : DEFAULT_AOD_CONFIG.pocketShield,
        batteryCutoffPct,
        showOverLockscreen: typeof data.showOverLockscreen === 'boolean' ? data.showOverLockscreen : DEFAULT_AOD_CONFIG.showOverLockscreen,
    };
};

export const loadAodConfig = (): AodConfig => {
    const raw = getStoredString(AOD_CONFIG_STORAGE_KEY, '');
    if (!raw) return DEFAULT_AOD_CONFIG;
    try {
        return normalizeAodConfig(JSON.parse(raw));
    } catch {
        return DEFAULT_AOD_CONFIG;
    }
};

export const saveAodConfig = (config: AodConfig): void => {
    setStoredString(AOD_CONFIG_STORAGE_KEY, JSON.stringify(normalizeAodConfig(config)));
};

/**
 * Computes bounded Lissajous pixel coordinates (`[-ampX, ampX]`, `[-ampY, ampY]`) so AMOLED
 * clock and lyric elements drift subtly across ticks without exceeding screen padding.
 */
export const computeLissajousOrbit = (
    stepIndex: number,
    amplitudeX = 6,
    amplitudeY = 5,
): AodPixelOffset => {
    const safeStep = Number.isFinite(stepIndex) ? Math.max(0, Math.floor(stepIndex)) : 0;
    const angle = (safeStep % 64) * ((Math.PI * 2) / 16);
    const x = Math.round(Math.sin(angle) * amplitudeX);
    const y = Math.round(Math.sin(angle * 2) * amplitudeY);
    return {
        x: x === 0 ? 0 : x,
        y: y === 0 ? 0 : y,
    };
};

/** Evaluates whether AOD should auto-engage under charging and battery floor safeguards. */
export const shouldAutoEnterAod = (config: AodConfig, battery: AodBatteryState): boolean => {
    if (!config.autoOnCharging) return false;
    if (!battery.charging) return false;
    if (!battery.charging && battery.levelPct < config.batteryCutoffPct) return false;
    return true;
};

/** Returns true when AOD visuals should actively illuminate pixels (not pocket-blocked or critically drained). */
export const isAodScreenActive = (
    isOpen: boolean,
    config: AodConfig,
    isProximityNear: boolean,
    battery: AodBatteryState,
): boolean => {
    if (!isOpen) return false;
    if (config.pocketShield && isProximityNear) return false;
    if (!battery.charging && battery.levelPct <= config.batteryCutoffPct) return false;
    return true;
};
