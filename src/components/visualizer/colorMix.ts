import { parseColorCached, parseColorChannels } from '../../utils/colorChannels';

// src/components/visualizer/colorMix.ts
// Shared color helpers for visualizer renderers.
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const mix = (from: number, to: number, amount: number) => from + (to - from) * amount;
const FALLBACK_RGB = { r: 255, g: 255, b: 255 };

const formatRgba = (channels: { r: number; g: number; b: number }, alpha: number) => (
    `rgba(${Math.round(clamp(channels.r, 0, 255))}, ${Math.round(clamp(channels.g, 0, 255))}, ${Math.round(clamp(channels.b, 0, 255))}, ${alpha})`
);

export const colorWithAlpha = (color: string, alpha: number) => {
    const normalizedAlpha = clamp(alpha, 0, 1);
    const { normalized, parsed } = parseColorCached(color);
    if (parsed === 'passthrough') return normalized;
    return formatRgba(parsed === 'fallback' ? FALLBACK_RGB : parsed, normalizedAlpha);
};

export { parseColorChannels };

/**
 * Suppress dark, muddy halos; fade in over midtones so animated RGB (0–255) does not pop.
 * Gated on HSV value (the brightest channel), not luma: saturated keyword colours such as red
 * #ef4444 or blue #2563eb have low luma but still glow cleanly, while near-black navy stays dark.
 */
export const resolveGlowColorStrength = (r: number, g: number, b: number): number => {
    const value = Math.max(r, g, b);
    const progress = clamp((value - 110) / 50, 0, 1);
    return progress * progress * (3 - 2 * progress);
};

export const mixColors = (from: string, to: string, amount: number, alpha = 1) => {
    const normalizedAmount = clamp(amount, 0, 1);
    const fromParsed = parseColorCached(from).parsed;
    const toParsed = parseColorCached(to).parsed;

    if (typeof fromParsed === 'string' || typeof toParsed === 'string') {
        return colorWithAlpha(normalizedAmount >= 0.5 ? to : from, alpha);
    }

    return `rgba(${Math.round(mix(fromParsed.r, toParsed.r, normalizedAmount))}, ${Math.round(mix(fromParsed.g, toParsed.g, normalizedAmount))}, ${Math.round(mix(fromParsed.b, toParsed.b, normalizedAmount))}, ${clamp(alpha, 0, 1)})`;
};
