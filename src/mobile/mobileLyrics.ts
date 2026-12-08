import type { Line, LyricData } from '../types';
import { LyricParserFactory } from '../utils/lyrics/LyricParserFactory';
import { detectNonTtmlTimedLyricFormat } from '../utils/lyrics/formatDetection';
import { mobileHttpRequest } from './nativeBridge';

// src/mobile/mobileLyrics.ts
// Searches LRCLIB and parses timed LRC/KRC/TTML payloads into shared LyricData structures.

export interface MobileLyricQuery {
    title: string;
    artist: string;
    album?: string;
    durationSec?: number;
}

const cleanMeta = (value: string): string => (
    String(value || '')
        .replace(/\s*[[(](official|audio|video|lyric|lyrics|hd|4k|remastered|feat\.?[^\])]+)[\])]/gi, '')
        .replace(/\s+/g, ' ')
        .trim()
);

export const parsePlainLyricsToLines = (text: string, durationSec: number): LyricData | null => {
    const rawLines = text
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(Boolean);
    if (!rawLines.length) return null;
    const total = durationSec > 10 ? durationSec : rawLines.length * 4;
    const step = total / rawLines.length;
    const lines: Line[] = rawLines.map((line, index) => ({
        startTime: index * step,
        endTime: (index + 1) * step,
        fullText: line,
        words: [{ text: line, startTime: index * step, endTime: (index + 1) * step }],
    }));
    return { lines };
};

export const parseMobileLrcContent = async (
    syncedLyrics: string,
    plainLyrics?: string,
    durationSec = 0,
): Promise<LyricData | null> => {
    const synced = syncedLyrics.trim();
    if (synced) {
        const parsed = await LyricParserFactory.parse({
            type: 'local',
            lrcContent: synced,
            formatHint: detectNonTtmlTimedLyricFormat(synced),
        });
        if (parsed?.lines?.length) return parsed;
    }
    if (plainLyrics?.trim()) {
        return parsePlainLyricsToLines(plainLyrics, durationSec);
    }
    return null;
};

interface LrclibRecord {
    syncedLyrics?: string;
    plainLyrics?: string;
}

export const fetchMobileLyrics = async (query: MobileLyricQuery): Promise<LyricData | null> => {
    const title = cleanMeta(query.title);
    const artist = cleanMeta(query.artist);
    if (!title) return null;

    const params = new URLSearchParams({ track_name: title });
    if (artist) params.set('artist_name', artist);
    if (query.album) params.set('album_name', query.album);
    if (query.durationSec && query.durationSec > 0) {
        params.set('duration', String(Math.round(query.durationSec)));
    }

    let record: LrclibRecord | null = null;
    try {
        const raw = await mobileHttpRequest('GET', `https://lrclib.net/api/get?${params.toString()}`);
        record = JSON.parse(raw) as LrclibRecord;
    } catch {
        record = null;
    }

    if (!record || (!record.syncedLyrics && !record.plainLyrics)) {
        try {
            const q = encodeURIComponent(artist ? `${artist} ${title}` : title);
            const rawList = await mobileHttpRequest('GET', `https://lrclib.net/api/search?q=${q}`);
            const items = JSON.parse(rawList) as LrclibRecord[];
            if (Array.isArray(items) && items.length > 0) {
                record = items.find(item => Boolean(item?.syncedLyrics)) ?? items[0];
            }
        } catch {
            return null;
        }
    }

    if (!record) return null;
    return parseMobileLrcContent(record.syncedLyrics || '', record.plainLyrics || '', query.durationSec || 0);
};
