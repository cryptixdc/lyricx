import type { Line, Word } from '../../../types';
import {
    buildDisplayWordsFromLayoutUnits,
    buildPostLyricLayoutUnits,
} from '../../../utils/lyrics/cjkSemanticLayout';
import { splitLyricGraphemes } from '../../../utils/lyrics/graphemeTiming';
import type { KeralaPreparedLine, KeralaPreparedToken } from '../kerala/keralaSceneModel';

// src/components/visualizer/alleppey/alleppeyLyricPrep.ts
// Grapheme-safe and CJK-semantic lyric preparation for Alappuzha Backwaters,
// preserving Malayalam conjuncts, chillus, vowel signs, Hindi matras, Vietnamese & CJK scripts.

const CJK_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uac00-\ud7af]/;
const CJK_OR_PUNCT_RE = /[\u3000-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uac00-\ud7af\uff00-\uffef\p{P}\p{S}]/u;
const WORD_CHAR_RE = /^[\p{L}\p{N}\p{M}]+$/u;

const shouldSpaceBetween = (prevText: string, nextText: string): boolean => {
    if (!prevText || !nextText) return false;
    const prevLast = splitLyricGraphemes(prevText).pop() ?? '';
    const nextFirst = splitLyricGraphemes(nextText)[0] ?? '';
    if (!prevLast || !nextFirst) return false;
    if (CJK_OR_PUNCT_RE.test(prevLast) || CJK_OR_PUNCT_RE.test(nextFirst)) return false;
    return WORD_CHAR_RE.test(prevLast) && WORD_CHAR_RE.test(nextFirst);
};

/**
 * Prepares a LYRICXY `Line` into display-ready, grapheme-preserving timed tokens.
 * Uses `buildPostLyricLayoutUnits` + `buildDisplayWordsFromLayoutUnits` when timed `Line.words` exist,
 * and falls back to `splitLyricGraphemes` word-preserving tokenization when `Line.words` is empty.
 */
export const prepareAlleppeyLine = (line: Line | null | undefined): KeralaPreparedLine | null => {
    if (!line) return null;

    if (line.words.length > 0) {
        const units = buildPostLyricLayoutUnits(line, { semantic: true, sticky: true });
        const displayWords: Word[] = buildDisplayWordsFromLayoutUnits(units);
        const sourceWords = displayWords.length > 0 ? displayWords : line.words;
        const tokens: KeralaPreparedToken[] = [];

        for (const word of sourceWords) {
            const raw = word.text;
            const trimmed = raw.trim();
            if (!trimmed) continue;
            const prev = tokens.length > 0 ? tokens[tokens.length - 1] : null;
            const spaceBefore = prev !== null
                && (/\s$/.test(prev.text) || /^\s/.test(raw) || shouldSpaceBetween(prev.text, trimmed));
            tokens.push({
                text: trimmed,
                spaceBefore,
                startTime: word.startTime,
                endTime: Math.max(word.startTime + 0.04, word.endTime),
            });
        }
        return tokens.length > 0 ? { line, tokens } : null;
    }

    const text = line.fullText.trim();
    if (!text) return null;
    const start = line.startTime;
    const end = Math.max(start + 0.6, line.endTime || start + 3.2);

    const rawTokens: Array<{ text: string; spaceBefore: boolean }> = [];
    let clusterWord = '';
    let pendingSpace = false;

    const pushCluster = (tokenText: string, explicitSpace: boolean) => {
        const prev = rawTokens.length > 0 ? rawTokens[rawTokens.length - 1] : null;
        const spaceBefore = prev !== null && (explicitSpace || shouldSpaceBetween(prev.text, tokenText));
        rawTokens.push({ text: tokenText, spaceBefore });
        pendingSpace = false;
    };

    // Split ONLY by grapheme clusters (Intl.Segmenter) so Malayalam conjuncts/chillus/vowel signs remain whole.
    for (const grapheme of splitLyricGraphemes(text)) {
        if (CJK_RE.test(grapheme)) {
            if (clusterWord) {
                pushCluster(clusterWord, pendingSpace);
                clusterWord = '';
            }
            pushCluster(grapheme, pendingSpace);
        } else if (/\s/.test(grapheme)) {
            if (clusterWord) {
                pushCluster(clusterWord, pendingSpace);
                clusterWord = '';
            }
            pendingSpace = true;
        } else {
            clusterWord += grapheme;
        }
    }
    if (clusterWord) pushCluster(clusterWord, pendingSpace);
    if (rawTokens.length === 0) return null;

    const step = (end - start) / rawTokens.length;
    return {
        line,
        tokens: rawTokens.map((tok, index) => ({
            text: tok.text,
            spaceBefore: tok.spaceBefore,
            startTime: start + index * step,
            endTime: start + (index + 1) * step,
        })),
    };
};

/** Splits overlong words safely by grapheme cluster boundary so scripts like Malayalam never break ligatures. */
export const wrapWordByGraphemes = (
    word: string,
    measureWidth: (candidate: string) => number,
    maxPx: number,
): string[] => {
    const graphemes = splitLyricGraphemes(word);
    if (graphemes.length <= 1) return word ? [word] : [];

    const chunks: string[] = [];
    let current = '';
    for (const g of graphemes) {
        const next = current + g;
        if (current && measureWidth(next) > maxPx) {
            chunks.push(current);
            current = g;
        } else {
            current = next;
        }
    }
    if (current) chunks.push(current);
    return chunks;
};
