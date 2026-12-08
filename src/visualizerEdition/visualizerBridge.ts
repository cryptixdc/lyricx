// src/visualizerEdition/visualizerBridge.ts
// Typed access to the Electron Visualizer Edition preload bridge (with safe null fallback on web).

export type VisualizerBridgeStatus = 'connecting' | 'connected' | 'waiting' | 'error';

export type VisualizerBridgeTrack = {
    title: string;
    artist: string;
    album: string;
    coverUrl: string | null;
    durationMs: number;
    progressMs: number;
    playing: boolean;
    status?: VisualizerBridgeStatus;
    source?: 'now-playing' | 'system-media' | 'none';
};

export type VisualizerBridgeLyricsResult = {
    syncedLyrics?: string;
    karaokeLyric?: string;
    translatedLyric?: string;
    plainLyrics?: string;
    title?: string;
    artist?: string;
    source?: string;
};

export type VisualizerWindowState = {
    alwaysOnTop: boolean;
    fullScreen: boolean;
};

export interface VisualizerBridgeApi {
    getTrack: () => Promise<VisualizerBridgeTrack | null>;
    getStatus: () => Promise<VisualizerBridgeStatus | null>;
    fetchLyrics: (query: {
        artist: string;
        title: string;
        album?: string;
        durationMs?: number;
    }) => Promise<VisualizerBridgeLyricsResult | null>;
    fetchCover?: (query: { artist: string; title: string }) => Promise<string | null>;
    setAlwaysOnTop?: (enabled: boolean) => Promise<boolean>;
    toggleFullscreen?: () => Promise<boolean>;
    getWindowState?: () => Promise<VisualizerWindowState | null>;
    onTrack: (callback: (track: VisualizerBridgeTrack) => void) => () => void;
    onStatus: (callback: (status: VisualizerBridgeStatus) => void) => () => void;
    onCycleStyle?: (callback: (delta: number) => void) => () => void;
    onWindowState?: (callback: (state: VisualizerWindowState) => void) => () => void;
}

export const getVisualizerBridge = (): VisualizerBridgeApi | null => {
    if (typeof window === 'undefined') return null;
    const candidate = (window as unknown as { visualizerBridge?: VisualizerBridgeApi }).visualizerBridge;
    return candidate ?? null;
};
