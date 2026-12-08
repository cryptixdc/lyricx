// src/components/visualizer/graphemeSegmenter.ts
// Shared grapheme cluster splitter preserving Indic conjuncts, emoji sequences, and accents when wrapping lines.

type IntlSegmenterCtor = new (locales?: string, options?: { granularity: 'grapheme' }) => {
    segment: (input: string) => Iterable<{ segment: string }>;
};

let sharedSegmenter: InstanceType<IntlSegmenterCtor> | null | undefined;

/** Splits text into user-perceived grapheme clusters cleanly without breaking complex script ligatures. */
export const segmentGraphemes = (text: string): string[] => {
    if (sharedSegmenter === undefined) {
        const ctor = (typeof Intl !== 'undefined' && 'Segmenter' in Intl)
            ? (Intl as unknown as { Segmenter: IntlSegmenterCtor }).Segmenter
            : null;
        sharedSegmenter = ctor ? new ctor(undefined, { granularity: 'grapheme' }) : null;
    }
    if (!sharedSegmenter) {
        return Array.from(text);
    }
    return Array.from(sharedSegmenter.segment(text), item => item.segment);
};
