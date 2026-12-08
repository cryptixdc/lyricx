import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInstance } from 'i18next';

// Starts the real i18n config against a fake system language and storage, across simulated restarts.
const storage = new Map<string, string>();
const setItem = vi.fn((key: string, value: string) => storage.set(key, value));
const setAppLocale = vi.fn(async () => {});

function systemLanguage(language: string) {
    vi.stubGlobal('navigator', { language, languages: [language] });
}

async function start() {
    vi.resetModules();
    // Each launch needs a fresh instance; the externalized package otherwise keeps its singleton.
    vi.doMock('i18next', () => ({ default: createInstance() }));
    const config = await import('../../../src/i18n/config');
    if (!config.default.isInitialized) {
        await new Promise<void>(resolve => config.default.on('initialized', () => resolve()));
    }
    return config;
}

beforeEach(() => {
    storage.clear();
    vi.clearAllMocks();
    const localStorage = {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem,
        removeItem: (key: string) => storage.delete(key),
    };
    vi.stubGlobal('localStorage', localStorage);
    vi.stubGlobal('window', { localStorage, electron: { setAppLocale } });
    vi.stubGlobal('document', { documentElement: { lang: 'en' } });
    systemLanguage('ml-IN');
});

afterEach(() => {
    vi.doUnmock('i18next');
    vi.unstubAllGlobals();
});

describe('app language preference', () => {
    it.each([undefined, 'system'])('ignores and drops a stale i18nextLng=en at startup with preference %s', async preference => {
        storage.set('i18nextLng', 'en');
        if (preference) storage.set('lyricx_app_language', preference);
        const { default: i18n, readStoredAppLanguagePreference } = await start();
        expect(readStoredAppLanguagePreference()).toBe('system');
        expect(i18n.resolvedLanguage).toBe('ml');
        expect(document.documentElement.lang).toBe('ml');
        expect(setAppLocale).toHaveBeenCalledWith('ml');
        expect(storage.has('i18nextLng')).toBe(false);
        expect(setItem).not.toHaveBeenCalled();
    });

    it.each(['en', 'ml', 'in', 'vi'] as const)('keeps an explicit %s over the system language', async preference => {
        storage.set('lyricx_app_language', preference);
        storage.set('i18nextLng', 'ml');
        const { default: i18n, readStoredAppLanguagePreference } = await start();
        expect(readStoredAppLanguagePreference()).toBe(preference);
        expect(i18n.resolvedLanguage).toBe(preference);
        expect(setItem).not.toHaveBeenCalled();
    });

    it.each([
        ['ml-IN', 'ml'],
        ['ml', 'ml'],
        ['id-ID', 'in'],
        ['vi-VN', 'vi'],
        ['fr-FR', 'en'],
    ])('starts a %s system in %s, the same bundle the follow-system switch picks', async (system, expected) => {
        systemLanguage(system);
        const { default: i18n, applyAppLanguagePreference } = await start();
        expect(i18n.resolvedLanguage).toBe(expected);
        expect(document.documentElement.lang).toBe(expected);
        await expect(applyAppLanguagePreference('system')).resolves.toBe(expected);
    });

    it('returns to the system language after a manual switch without saving the detected result', async () => {
        const { default: i18n, applyAppLanguagePreference } = await start();
        await applyAppLanguagePreference('en');
        expect(i18n.resolvedLanguage).toBe('en');
        expect(storage.get('lyricx_app_language')).toBe('en');
        systemLanguage('vi-VN');
        await expect(applyAppLanguagePreference('system')).resolves.toBe('vi');
        expect(i18n.resolvedLanguage).toBe('vi');
        expect(storage.get('lyricx_app_language')).toBe('system');
        expect(setAppLocale).toHaveBeenLastCalledWith('vi');
        expect(setItem.mock.calls.map(([key]) => key)).toEqual(['lyricx_app_language', 'lyricx_app_language']);
    });

    it('follows a changed system language on the next launch', async () => {
        storage.set('lyricx_app_language', 'system');
        expect((await start()).default.resolvedLanguage).toBe('ml');
        systemLanguage('vi-VN');
        expect((await start()).default.resolvedLanguage).toBe('vi');
        expect(setItem).not.toHaveBeenCalled();
    });
});
