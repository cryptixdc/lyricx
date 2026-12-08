import type { AodBatteryState } from './aod/aodModel';

// src/mobile/nativeBridge.ts
// Typed bridge for Android Capacitor plugins (LyricHttp, MediaLibrary, AlwaysOnDisplay, NowPlayingSync)
// with graceful web browser fallbacks so mobile previews work on desktop browsers too.

export interface LocalMobileTrack {
    id: string;
    title: string;
    artist: string;
    album: string;
    durationSec: number;
    uri: string;
    artworkDataUrl?: string | null;
}

export interface MobilePlaybackEvent {
    playing: boolean;
    positionMs: number;
    durationMs: number;
}

export interface CompanionNowPlaying {
    title: string;
    artist: string;
    album: string;
    durationMs: number;
    progressMs: number;
    playing: boolean;
    sourcePackage?: string;
}

export interface NativeAodCapabilities {
    available: boolean;
    hasNotificationListener: boolean;
    hasAudioPermission: boolean;
    canKeepScreenOn: boolean;
    hasProximitySensor: boolean;
    supportsDreamSettings: boolean;
}

interface CapPluginMap {
    LyricHttp?: {
        get?: (opts: { url: string }) => Promise<{ status: number; body: string }>;
        post?: (opts: { url: string; body: string }) => Promise<{ status: number; body: string }>;
        openExternal?: (opts: { url: string }) => Promise<void>;
    };
    MediaLibrary?: {
        hasAudioPermission?: () => Promise<{ granted: boolean }>;
        requestAudioPermission?: () => Promise<{ granted: boolean }>;
        getLocalTracks?: () => Promise<{ tracks: LocalMobileTrack[] }>;
        playTrack?: (opts: { uri: string; title: string; artist: string; album?: string; artwork?: string }) => Promise<void>;
        syncSessionMetadata?: (opts: { title: string; artist: string; album?: string; durationSec?: number; positionSec?: number; playing: boolean }) => Promise<void>;
        pauseTrack?: () => Promise<void>;
        resumeTrack?: () => Promise<void>;
        seekTo?: (opts: { positionMs: number }) => Promise<void>;
        stopTrack?: () => Promise<void>;
        getPosition?: () => Promise<MobilePlaybackEvent>;
        addListener?: (event: string, cb: (payload: unknown) => void) => PluginListenerHandle | Promise<PluginListenerHandle>;
    };
    AlwaysOnDisplay?: {
        enterAod?: (opts: { brightness: number; showOverLockscreen: boolean; pocketShield: boolean }) => Promise<void>;
        exitAod?: () => Promise<void>;
        setBrightness?: (opts: { brightness: number }) => Promise<void>;
        setLockscreenMode?: (opts: { enabled: boolean }) => Promise<void>;
        openDreamSettings?: () => Promise<void>;
        getCapabilities?: () => Promise<Partial<NativeAodCapabilities>>;
        getBatteryState?: () => Promise<AodBatteryState>;
        addListener?: (event: string, cb: (payload: unknown) => void) => PluginListenerHandle | Promise<PluginListenerHandle>;
    };
    VisualizerBridge?: {
        isListening?: () => Promise<{ value: boolean }>;
        requestPermission?: () => Promise<void>;
        getNowPlaying?: () => Promise<CompanionNowPlaying>;
        setAllowedPackages?: (opts: { packagesCsv: string }) => Promise<void>;
        addListener?: (event: string, cb: (payload: CompanionNowPlaying) => void) => PluginListenerHandle | Promise<PluginListenerHandle>;
    };
    App?: {
        addListener?: (event: string, cb: (payload: unknown) => void) => PluginListenerHandle | Promise<PluginListenerHandle>;
        exitApp?: () => Promise<void>;
    };
}

interface CapGlobal {
    Capacitor?: {
        Plugins?: CapPluginMap;
        isNativePlatform?: () => boolean;
    };
}

const getPlugins = (): CapPluginMap | null => {
    if (typeof window === 'undefined') return null;
    return (window as unknown as CapGlobal).Capacitor?.Plugins ?? null;
};

export const isNativeAndroid = (): boolean => {
    if (typeof window === 'undefined') return false;
    return Boolean((window as unknown as CapGlobal).Capacitor?.isNativePlatform?.());
};

export const hasNativeHttpBridge = (): boolean => Boolean(getPlugins()?.LyricHttp);

export const mobileHttpRequest = async (method: 'GET' | 'POST', url: string, body?: string): Promise<string> => {
    const httpPlugin = getPlugins()?.LyricHttp;
    if (httpPlugin) {
        const res = method === 'POST'
            ? await httpPlugin.post?.({ url, body: body ?? '{}' })
            : await httpPlugin.get?.({ url });
        if (res) {
            if (res.status >= 400) throw new Error(`HTTP ${res.status}`);
            return res.body || '';
        }
    }
    const init: RequestInit = { method };
    if (method === 'POST') {
        init.headers = { 'Content-Type': 'application/json' };
        init.body = body;
    }
    const response = await fetch(url, init);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.text();
};

export const openExternalUrl = async (url: string): Promise<void> => {
    const httpPlugin = getPlugins()?.LyricHttp;
    if (httpPlugin?.openExternal) {
        await httpPlugin.openExternal({ url });
        return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
};

export interface PluginListenerHandle {
    remove: () => void | Promise<void>;
}

interface ListenablePlugin<T = unknown> {
    addListener?: (event: string, cb: (payload: T) => void) => unknown;
}

/**
 * Attaches a listener safely whether the underlying Capacitor bridge returns a Promise
 * or a synchronous PluginListenerHandle (common on Android Capacitor.Plugins proxies).
 */
export const addPluginListener = <T = unknown>(
    plugin: ListenablePlugin<T> | null | undefined,
    event: string,
    cb: (payload: T) => void,
    onHandle: (handle: PluginListenerHandle) => void,
    isDisposed?: () => boolean,
): void => {
    if (!plugin?.addListener) return;
    try {
        const res = plugin.addListener(event, cb);
        void Promise.resolve(res as PluginListenerHandle | Promise<PluginListenerHandle> | undefined)
            .then((handle) => {
                if (!handle || typeof handle.remove !== 'function') return;
                if (isDisposed?.()) {
                    try { void handle.remove(); } catch { /* ignore */ }
                } else {
                    onHandle(handle);
                }
            })
            .catch(() => {});
    } catch {
        // Ignore unavailable native listener bridges.
    }
};

export const getMediaLibraryPlugin = () => getPlugins()?.MediaLibrary ?? null;
export const getAodPlugin = () => getPlugins()?.AlwaysOnDisplay ?? null;
export const getCompanionPlugin = () => getPlugins()?.VisualizerBridge ?? null;
export const getCapAppPlugin = () => getPlugins()?.App ?? null;

export const readNativeCapabilities = async (): Promise<NativeAodCapabilities> => {
    const aod = getAodPlugin();
    const media = getMediaLibraryPlugin();
    const companion = getCompanionPlugin();
    const [aodCaps, audioPerm, listenerPerm] = await Promise.all([
        Promise.resolve(aod?.getCapabilities?.()).catch(() => ({})),
        Promise.resolve(media?.hasAudioPermission?.()).catch(() => ({ granted: false })),
        Promise.resolve(companion?.isListening?.()).catch(() => ({ value: false })),
    ]);
    return {
        available: Boolean(aod),
        canKeepScreenOn: Boolean(aod || (typeof navigator !== 'undefined' && 'wakeLock' in navigator)),
        hasProximitySensor: Boolean((aodCaps as Partial<NativeAodCapabilities> | undefined)?.hasProximitySensor),
        supportsDreamSettings: Boolean((aodCaps as Partial<NativeAodCapabilities> | undefined)?.supportsDreamSettings),
        hasAudioPermission: Boolean((audioPerm as { granted?: boolean } | undefined)?.granted),
        hasNotificationListener: Boolean((listenerPerm as { value?: boolean } | undefined)?.value),
    };
};

export const subscribeBatteryState = (onUpdate: (state: AodBatteryState) => void): (() => void) => {
    let disposed = false;
    const aod = getAodPlugin();
    let nativeHandle: PluginListenerHandle | null = null;

    if (aod?.getBatteryState) {
        try {
            void Promise.resolve(aod.getBatteryState())
                .then(state => {
                    if (!disposed && state) onUpdate(state);
                })
                .catch(() => {});
        } catch {
            /* ignore */
        }
    }
    addPluginListener(
        aod,
        'batteryChange',
        (payload) => {
            if (!disposed && payload && typeof payload === 'object') {
                onUpdate(payload as AodBatteryState);
            }
        },
        (handle) => { nativeHandle = handle; },
        () => disposed,
    );

    // Web Battery Status API fallback when running in Chrome/desktop WebView
    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & {
        getBattery?: () => Promise<{ level: number; charging: boolean; addEventListener: (k: string, fn: () => void) => void; removeEventListener: (k: string, fn: () => void) => void }>;
    }) : null;
    let cleanupWeb: (() => void) | null = null;
    if (!aod && nav?.getBattery) {
        void nav.getBattery().then(battery => {
            if (disposed) return;
            const emit = () => onUpdate({ levelPct: Math.round(battery.level * 100), charging: battery.charging });
            emit();
            battery.addEventListener('levelchange', emit);
            battery.addEventListener('chargingchange', emit);
            cleanupWeb = () => {
                battery.removeEventListener('levelchange', emit);
                battery.removeEventListener('chargingchange', emit);
            };
        }).catch(() => {});
    }

    return () => {
        disposed = true;
        if (nativeHandle) void nativeHandle.remove();
        cleanupWeb?.();
    };
};
