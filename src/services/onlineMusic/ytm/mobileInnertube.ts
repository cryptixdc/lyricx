// src/services/onlineMusic/ytm/mobileInnertube.ts
// Public Innertube WEB_REMIX search & alternate-video resolver for the mobile Capacitor edition.

export interface StreamCatalogTrack {
    id: string;
    title: string;
    artist: string;
    durationText: string;
    durationSec: number;
    subtitle: string;
    thumbUrl: string;
}

const YTM_WEB_KEY = 'AIzaSyC9XL3ZjWddXya6X74dJoCTL-WEYFDNX30';
const SONGS_FILTER_PARAMS = 'EgWKAQIIAWoMEAMQBBAJEAoQBRAV';

export type MobileHttpPoster = (url: string, body: string) => Promise<string>;

const runsText = (node: { runs?: { text: string }[]; simpleText?: string } | undefined): string => {
    if (!node) return '';
    if (Array.isArray(node.runs)) return node.runs.map(r => r.text).join('');
    return node.simpleText || '';
};

const parseDurationLabel = (label: string): number => {
    if (!label) return 0;
    const parts = label.trim().split(':').map(Number);
    if (parts.some(Number.isNaN)) return 0;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return 0;
};

const collectRenderers = (node: unknown, out: Record<string, unknown>[]): void => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
        for (const item of node) collectRenderers(item, out);
        return;
    }
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
        if (key === 'musicResponsiveListItemRenderer' && value && typeof value === 'object') {
            out.push(value as Record<string, unknown>);
        } else {
            collectRenderers(value, out);
        }
    }
};

const parseInnertubeSongs = (rawJson: string): StreamCatalogTrack[] => {
    const parsed = JSON.parse(rawJson) as unknown;
    const items: Record<string, unknown>[] = [];
    collectRenderers(parsed, items);

    const seen = new Set<string>();
    const tracks: StreamCatalogTrack[] = [];
    for (const item of items) {
        const flexColumns = (item.flexColumns as Record<string, unknown>[] | undefined) ?? [];
        const firstCol = (flexColumns[0]?.musicResponsiveListItemFlexColumnRenderer as Record<string, unknown> | undefined) ?? {};
        const firstText = firstCol.text as { runs?: Array<{ text: string; navigationEndpoint?: { watchEndpoint?: { videoId?: string } } }>; simpleText?: string } | undefined;
        const playlistData = item.playlistItemData as { videoId?: string } | undefined;
        const videoId = playlistData?.videoId || firstText?.runs?.[0]?.navigationEndpoint?.watchEndpoint?.videoId;
        const title = runsText(firstText).trim();
        if (!videoId || !title || seen.has(videoId)) continue;
        seen.add(videoId);

        const secondCol = flexColumns[1]?.musicResponsiveListItemFlexColumnRenderer as { text?: { runs?: { text: string }[]; simpleText?: string } } | undefined;
        const thirdCol = flexColumns[2]?.musicResponsiveListItemFlexColumnRenderer as { text?: { runs?: { text: string }[]; simpleText?: string } } | undefined;
        const subRaw = runsText(secondCol?.text).trim();
        const segs = subRaw.split('•').map(s => s.trim()).filter(Boolean);
        let artist = (segs[0] || subRaw).replace(/^Song\s*$/i, '').trim();
        if (/^Song$/i.test(segs[0] || '') && segs.length > 1) artist = segs[1];

        const lenCol = runsText(thirdCol?.text).trim();
        const lastSeg = segs.length ? segs[segs.length - 1] : '';
        const durationText = /^\d+:\d+/.test(lenCol) ? lenCol : (/^\d+:\d+/.test(lastSeg) ? lastSeg : '');
        const thumbObj = item.thumbnail as { musicThumbnailRenderer?: { thumbnail?: { thumbnails?: Array<{ url?: string }> } } } | undefined;
        const thumbs = thumbObj?.musicThumbnailRenderer?.thumbnail?.thumbnails ?? [];
        const thumbUrl = thumbs.length ? (thumbs[thumbs.length - 1].url || '') : '';

        tracks.push({
            id: videoId,
            title,
            artist,
            durationText,
            durationSec: parseDurationLabel(durationText),
            subtitle: subRaw + (lenCol && !subRaw.includes(lenCol) ? ` · ${lenCol}` : ''),
            thumbUrl: /^https?:\/\//i.test(thumbUrl) ? thumbUrl : '',
        });
        if (tracks.length >= 25) break;
    }
    return tracks;
};

const runSearch = async (query: string, songsOnly: boolean, hl: string, httpPost: MobileHttpPoster): Promise<StreamCatalogTrack[]> => {
    const payload: Record<string, unknown> = {
        context: {
            client: {
                clientName: 'WEB_REMIX',
                clientVersion: '1.20250310.01.00',
                hl: hl === 'ml' ? 'ml' : 'en',
                gl: 'US',
            },
        },
        query: query.trim(),
    };
    if (songsOnly) payload.params = SONGS_FILTER_PARAMS;
    const raw = await httpPost(
        `https://music.youtube.com/youtubei/v1/search?key=${YTM_WEB_KEY}&prettyPrint=false`,
        JSON.stringify(payload),
    );
    return parseInnertubeSongs(raw);
};

/** Searches tracks with song-filter first and broad fallback if empty. */
export const searchYtmMobileSongs = async (
    query: string,
    hl: string,
    httpPost: MobileHttpPoster,
): Promise<StreamCatalogTrack[]> => {
    const filtered = await runSearch(query, true, hl, httpPost);
    if (filtered.length > 0) return filtered;
    return runSearch(query, false, hl, httpPost);
};

/** Resolves an embeddable audio fallback candidate when an embed returns Error 101/150/153. */
export const findYtmMobileFallback = async (
    title: string,
    artist: string,
    failedIds: ReadonlySet<string>,
    hl: string,
    httpPost: MobileHttpPoster,
): Promise<StreamCatalogTrack | null> => {
    const candidates = await runSearch(`${title} ${artist} audio`, false, hl, httpPost);
    return candidates.find(item => !failedIds.has(item.id)) ?? null;
};

export interface StreamEmbedHandle {
    playVideo: () => void;
    pauseVideo: () => void;
    stopVideo: () => void;
    seekTo: (sec: number, allowSeekAhead: boolean) => void;
    getCurrentTime: () => number;
    loadVideoById: (id: string) => void;
}

interface YtIframeGlobal {
    YT?: {
        PlayerState?: { PLAYING: number; ENDED: number; PAUSED: number };
        Player?: new (
            elId: string,
            opts: {
                videoId: string;
                playerVars: Record<string, string | number>;
                events: {
                    onReady?: (e: { target: StreamEmbedHandle }) => void;
                    onStateChange?: (e: { data: number }) => void;
                    onError?: () => void;
                };
            },
        ) => StreamEmbedHandle;
    };
    onYouTubeIframeAPIReady?: () => void;
}

export const buildYtmExternalUrl = (trackId: string): string => (
    `https://music.youtube.com/watch?v=${encodeURIComponent(trackId)}`
);

export const mountYtmEmbedPlayer = (
    elementId: string,
    scriptId: string,
    videoId: string,
    callbacks: {
        onPlaying: () => void;
        onPaused: () => void;
        onEnded: () => void;
        onError: () => void;
        onPlayerCreated: (player: StreamEmbedHandle) => void;
        shouldAutoMountOnReady: () => boolean;
    },
): void => {
    const g = window as unknown as YtIframeGlobal;
    const mount = () => {
        if (!g.YT?.Player) return;
        const orig = window.location.origin.startsWith('http') ? window.location.origin : 'https://localhost';
        let ready = false;
        let pendingVideoId: string | null = null;
        let pendingDesiredPlay: boolean | null = null;
        let pendingSeekSec: number | null = null;

        const rawPlayer = new g.YT.Player(elementId, {
            videoId,
            playerVars: { autoplay: 1, playsinline: 1, rel: 0, enablejsapi: 1, origin: orig },
            events: {
                onReady: (e) => {
                    ready = true;
                    try {
                        if (pendingVideoId) {
                            e.target.loadVideoById(pendingVideoId);
                            pendingVideoId = null;
                        }
                        if (pendingSeekSec !== null) {
                            e.target.seekTo(pendingSeekSec, true);
                            pendingSeekSec = null;
                        }
                        if (pendingDesiredPlay === false) {
                            e.target.pauseVideo();
                        } else if (callbacks.shouldAutoMountOnReady()) {
                            e.target.playVideo();
                        } else {
                            e.target.pauseVideo();
                        }
                        pendingDesiredPlay = null;
                    } catch {
                        /* ignore */
                    }
                },
                onStateChange: (e) => {
                    const ps = g.YT?.PlayerState;
                    if (ps && e.data === ps.PLAYING) callbacks.onPlaying();
                    else if (ps && e.data === ps.ENDED) callbacks.onEnded();
                    else if (e.data === 2 || (ps && e.data === ps.PAUSED)) callbacks.onPaused();
                },
                onError: callbacks.onError,
            },
        });

        const safeHandle: StreamEmbedHandle = {
            loadVideoById: (id) => {
                if (ready && typeof rawPlayer.loadVideoById === 'function') rawPlayer.loadVideoById(id);
                else pendingVideoId = id;
            },
            playVideo: () => {
                if (ready && typeof rawPlayer.playVideo === 'function') rawPlayer.playVideo();
                else pendingDesiredPlay = true;
            },
            pauseVideo: () => {
                if (ready && typeof rawPlayer.pauseVideo === 'function') rawPlayer.pauseVideo();
                else pendingDesiredPlay = false;
            },
            stopVideo: () => {
                pendingDesiredPlay = false;
                if (ready && typeof rawPlayer.stopVideo === 'function') rawPlayer.stopVideo();
            },
            seekTo: (sec, allowSeekAhead) => {
                if (ready && typeof rawPlayer.seekTo === 'function') rawPlayer.seekTo(sec, allowSeekAhead);
                else pendingSeekSec = sec;
            },
            getCurrentTime: () => (ready && typeof rawPlayer.getCurrentTime === 'function' ? rawPlayer.getCurrentTime() : 0),
        };
        callbacks.onPlayerCreated(safeHandle);
    };

    if (g.YT?.Player) {
        mount();
        return;
    }
    g.onYouTubeIframeAPIReady = () => {
        if (callbacks.shouldAutoMountOnReady()) {
            mount();
        }
    };
    if (!document.getElementById(scriptId)) {
        const script = document.createElement('script');
        script.id = scriptId;
        script.src = 'https://www.youtube.com/iframe_api';
        document.head.appendChild(script);
    }
};
