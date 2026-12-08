// src/utils/colorChannels.ts
// Bounded color-string parsing helper for hex (#rgb, #rrggbb) and rgb()/rgba() CSS colors.

export type RgbChannels = { r: number; g: number; b: number };
export type ParsedColor = RgbChannels | 'fallback' | 'passthrough';

const PARSED_COLOR_LIMIT = 512;
const parsedColors = new Map<string, ParsedColor>();

const isFiniteChannel = (value: number) => Number.isFinite(value);

const readColor = (normalizedColor: string): ParsedColor => {
    if (!normalizedColor) return 'fallback';

    if (normalizedColor.startsWith('#')) {
        const hex = normalizedColor.slice(1);
        const parse = (value: string) => Number.parseInt(value, 16);

        if (/^[0-9a-fA-F]{3}$/.test(hex)) {
            return {
                r: parse(hex[0] + hex[0]),
                g: parse(hex[1] + hex[1]),
                b: parse(hex[2] + hex[2]),
            };
        }

        if (/^[0-9a-fA-F]{6}$/.test(hex)) {
            return {
                r: parse(hex.slice(0, 2)),
                g: parse(hex.slice(2, 4)),
                b: parse(hex.slice(4, 6)),
            };
        }

        return 'fallback';
    }

    const rgbMatch = normalizedColor.match(/^rgba?\(([^)]+)\)$/);
    if (rgbMatch) {
        const [r, g, b] = rgbMatch[1].split(',').slice(0, 3).map(part => Number.parseFloat(part.trim()));
        if ([r, g, b].every(isFiniteChannel)) {
            return { r, g, b };
        }
        return 'fallback';
    }

    return 'passthrough';
};

export const parseColorCached = (color: string): { normalized: string; parsed: ParsedColor } => {
    const normalized = typeof color === 'string' ? color.trim() : '';
    let parsed = parsedColors.get(normalized);
    if (parsed === undefined) {
        if (parsedColors.size >= PARSED_COLOR_LIMIT) {
            const oldest = parsedColors.keys().next();
            if (!oldest.done) parsedColors.delete(oldest.value);
        }
        parsed = readColor(normalized);
        parsedColors.set(normalized, parsed);
    }
    return { normalized, parsed };
};

/** Returns RGB channels for hex/rgb() inputs, or null for named/unsupported color strings. */
export const parseColorChannels = (color: string): RgbChannels | null => {
    const { parsed } = parseColorCached(color);
    return typeof parsed === 'string' ? null : { ...parsed };
};
