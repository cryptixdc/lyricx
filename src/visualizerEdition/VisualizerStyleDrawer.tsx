import React, { useState } from 'react';
import { ChevronDown, Moon, RefreshCw, RotateCcw, SlidersHorizontal, Sun, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
    VISUALIZER_REGISTRY,
    getVisualizerModeLabel,
    getVisualizerRegistryEntry,
} from '../components/visualizer/registry';
import {
    VISUALIZER_BACKGROUND_REGISTRY,
    getVisualizerBackgroundModeLabel,
    getVisualizerBackgroundRegistryEntry,
} from '../components/visualizer/backgrounds/registry';
import { BackgroundModeGlyph, VisualizerModeGlyph } from '../components/visualizer/modeGlyphs';
import {
    backgroundTuningActions,
    getVisualizerTuning,
    type VisualizerTuningBundle,
} from '../components/visualizer/tuningRegistry';
import type { VisualizerBackgroundConfig } from '../components/visualizer/backgrounds/definition';
import { resolveVisualizerBackgroundMode } from '../stores/visualizerSettingsPersistence';
import { setStoredString } from '../stores/storagePrimitives';
import { useVisualizerSettingsStore } from '../stores/useVisualizerSettingsStore';
import { useThemeSettingsStore } from '../stores/useThemeSettingsStore';
import { useTypographySettingsStore } from '../stores/useTypographySettingsStore';
import { APP_LANGUAGE_STORAGE_KEY, type AppLanguagePreference } from '../i18n/config';
import {
    kitMotionTokens,
    SettingsKitThemeContext,
    settingsTokens,
    useKitReducedMotion,
} from '../components/modal/settings/kit';
import type { Theme, VisualizerMode } from '../types';

// src/visualizerEdition/VisualizerStyleDrawer.tsx
// Style, background, quick-tuning, and appearance switcher drawer for the Visualizer Edition.

interface VisualizerStyleDrawerProps {
    open: boolean;
    onClose: () => void;
    theme: Theme;
    isDaylight: boolean;
    visualizerMode: VisualizerMode;
    visualizerTunings: VisualizerTuningBundle;
    backgroundConfig: VisualizerBackgroundConfig;
    onRefreshLyrics: () => void;
    hasTrack: boolean;
}

const FONT_SCALE_PRESETS = [
    { label: '90%', value: 0.9 },
    { label: '100%', value: 1 },
    { label: '115%', value: 1.15 },
    { label: '130%', value: 1.3 },
];

const LANGUAGE_OPTIONS: { code: Exclude<AppLanguagePreference, 'system'>; label: string }[] = [
    { code: 'en', label: 'EN' },
    { code: 'ml', label: 'ML' },
    { code: 'in', label: 'ID' },
    { code: 'vi', label: 'VI' },
];

const VisualizerStyleDrawer: React.FC<VisualizerStyleDrawerProps> = ({
    open,
    onClose,
    theme,
    isDaylight,
    visualizerMode,
    visualizerTunings,
    backgroundConfig,
    onRefreshLyrics,
    hasTrack,
}) => {
    const { t, i18n } = useTranslation();
    const handleSetVisualizerMode = useVisualizerSettingsStore(state => state.handleSetVisualizerMode);
    const handleSetVisualizerBackgroundMode = useVisualizerSettingsStore(state => state.handleSetVisualizerBackgroundMode);
    const visualizerBackgroundMode = useVisualizerSettingsStore(state => state.visualizerBackgroundMode);
    const setDaylightPreference = useThemeSettingsStore(state => state.setDaylightPreference);
    const useCoverColorBg = useThemeSettingsStore(state => state.useCoverColorBg);
    const handleToggleCoverColorBg = useThemeSettingsStore(state => state.handleToggleCoverColorBg);
    const lyricsFontScale = useTypographySettingsStore(state => state.lyricsFontScale);
    const handleSetLyricsFontScale = useTypographySettingsStore(state => state.handleSetLyricsFontScale);
    const kitReducedMotion = useKitReducedMotion();
    const [advancedOpen, setAdvancedOpen] = useState(false);

    if (!open) return null;

    const kitThemeValue = { isDaylight, theme };
    const drawerStyle = {
        '--text-primary': isDaylight ? '#18181b' : '#f4f4f5',
        ...settingsTokens(isDaylight, theme),
        ...kitMotionTokens(kitReducedMotion),
    } as React.CSSProperties;

    const resolvedBackgroundMode = resolveVisualizerBackgroundMode(visualizerBackgroundMode, visualizerMode);
    const styleEntry = getVisualizerRegistryEntry(visualizerMode);
    const styleTuning = getVisualizerTuning(visualizerMode);
    const styleTuningValue = styleTuning?.read(visualizerTunings);
    const updateStyleTuning = (patch: Record<string, unknown>) => {
        const save = styleTuning && (useVisualizerSettingsStore.getState() as unknown as Record<string, unknown>)[styleTuning.settingsSetterKey];
        if (typeof save === 'function') {
            (save as (value: Record<string, unknown>) => void)(patch);
        }
    };
    const styleTuningKey = styleTuning?.settingsResetterKey;
    const resetStyleTuning = () => {
        if (!styleTuningKey) return;
        const reset = (useVisualizerSettingsStore.getState() as unknown as Record<string, unknown>)[styleTuningKey];
        if (typeof reset === 'function') {
            (reset as () => void)();
        }
    };
    const styleQuickControls = styleEntry.renderQuickControls?.({
        t,
        isDaylight,
        theme,
        tuning: styleTuningValue,
        onTuningChange: updateStyleTuning,
        settings: useVisualizerSettingsStore.getState(),
    });
    const hasStyleQuickControls = styleQuickControls !== null && styleQuickControls !== undefined && styleQuickControls !== false;
    const styleSettingsPanel = styleEntry.renderSettingsPanel?.({
        t,
        isDaylight,
        theme,
        controlCardBg: isDaylight ? 'bg-zinc-900/5 border-zinc-900/10' : 'bg-white/5 border-white/10',
        rangeInputClass: 'w-full h-1.5 rounded-lg appearance-none cursor-pointer accent-violet-500 bg-current/15',
        tuning: styleTuningValue,
        onTuningChange: updateStyleTuning,
        settings: useVisualizerSettingsStore.getState(),
    });
    const hasStyleSettingsPanel = styleSettingsPanel !== null && styleSettingsPanel !== undefined && styleSettingsPanel !== false;

    const backgroundQuickControls = getVisualizerBackgroundRegistryEntry(resolvedBackgroundMode).renderQuickControls?.({
        config: {
            ...backgroundConfig,
            common: { ...backgroundConfig.common, useCoverColorBg },
        },
        actions: {
            common: {
                onCoverColorChange: handleToggleCoverColorBg,
                onDisableVignetteChange: useVisualizerSettingsStore.getState().handleToggleDisableVisualizerVignette,
            },
            ...backgroundTuningActions(useVisualizerSettingsStore.getState() as unknown as Record<string, unknown>),
        },
        t,
        isDaylight,
        theme,
    });
    const hasBgQuickControls = backgroundQuickControls !== null && backgroundQuickControls !== undefined && backgroundQuickControls !== false;

    const surfaceClass = isDaylight
        ? 'bg-white/85 text-zinc-900 border-zinc-900/15 shadow-2xl'
        : 'bg-zinc-950/82 text-zinc-100 border-white/15 shadow-2xl';
    const subtleText = isDaylight ? 'text-zinc-500' : 'text-zinc-400';
    const itemIdle = isDaylight
        ? 'bg-zinc-900/5 hover:bg-zinc-900/10 border-transparent text-zinc-800'
        : 'bg-white/5 hover:bg-white/10 border-transparent text-zinc-200';
    const itemActive = isDaylight
        ? 'bg-violet-600 text-white border-violet-500 shadow-sm'
        : 'bg-violet-500/90 text-white border-violet-300/60 shadow-sm';

    const handleLanguageChange = (code: Exclude<AppLanguagePreference, 'system'>) => {
        try {
            setStoredString(APP_LANGUAGE_STORAGE_KEY, code);
        } catch {
            // Storage may be unavailable.
        }
        void i18n.changeLanguage(code);
    };

    const currentLang = LANGUAGE_OPTIONS.find(opt => (i18n.language || '').toLowerCase().startsWith(opt.code))?.code ?? 'en';

    return (
        <SettingsKitThemeContext.Provider value={kitThemeValue}>
            <aside
                style={drawerStyle}
                className={`fixed top-4 right-4 bottom-20 z-50 w-[min(420px,calc(100vw-2rem))] rounded-2xl border backdrop-blur-2xl flex flex-col overflow-hidden ${surfaceClass}`}
                aria-label={t('visualizerEdition.styleDrawerTitle')}
            >
                <div className="flex items-center justify-between px-4 py-3 border-b border-current/10">
                    <div>
                        <p className={`text-[10px] uppercase tracking-[0.18em] font-semibold ${subtleText}`}>
                            {t('visualizerEdition.badge')}
                        </p>
                        <h2 className="text-sm font-semibold leading-tight">
                            {t('visualizerEdition.styleDrawerTitle')}
                        </h2>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => setDaylightPreference(!isDaylight)}
                            className={`p-2 rounded-lg transition-colors ${itemIdle}`}
                            title={isDaylight ? t('visualizerEdition.switchToDark') : t('visualizerEdition.switchToLight')}
                            aria-label={isDaylight ? t('visualizerEdition.switchToDark') : t('visualizerEdition.switchToLight')}
                        >
                            {isDaylight ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                        </button>
                        {hasTrack && (
                            <button
                                type="button"
                                onClick={onRefreshLyrics}
                                className={`p-2 rounded-lg transition-colors ${itemIdle}`}
                                title={t('visualizerEdition.refreshLyrics')}
                                aria-label={t('visualizerEdition.refreshLyrics')}
                            >
                                <RefreshCw className="w-4 h-4" />
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={onClose}
                            className={`p-2 rounded-lg transition-colors ${itemIdle}`}
                            aria-label={t('visualizerEdition.close')}
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto px-4 py-3 space-y-5">
                    <section>
                        <div className="flex items-center justify-between mb-2">
                            <h3 className={`text-[11px] uppercase tracking-[0.14em] font-semibold ${subtleText}`}>
                                {t('visualizerEdition.lyricStyles')} ({VISUALIZER_REGISTRY.length})
                            </h3>
                            <span className="text-xs font-medium opacity-80">
                                {getVisualizerModeLabel(visualizerMode, t)}
                            </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                            {VISUALIZER_REGISTRY.map(entry => {
                                const active = entry.mode === visualizerMode;
                                return (
                                    <button
                                        key={entry.mode}
                                        type="button"
                                        onClick={() => handleSetVisualizerMode(entry.mode)}
                                        className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-left text-xs font-medium transition-all ${active ? itemActive : itemIdle}`}
                                    >
                                        <span className="shrink-0 opacity-90">
                                            <VisualizerModeGlyph mode={entry.mode} size={15} />
                                        </span>
                                        <span className="truncate">{getVisualizerModeLabel(entry.mode, t)}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </section>

                    <section>
                        <div className="flex items-center justify-between mb-2">
                            <h3 className={`text-[11px] uppercase tracking-[0.14em] font-semibold ${subtleText}`}>
                                {t('visualizerEdition.backgrounds')}
                            </h3>
                            <span className="text-xs font-medium opacity-80">
                                {getVisualizerBackgroundModeLabel(resolvedBackgroundMode, t)}
                            </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                            {VISUALIZER_BACKGROUND_REGISTRY.map(entry => {
                                const bgMode = entry.mode;
                                const active = bgMode === resolvedBackgroundMode;
                                return (
                                    <button
                                        key={entry.mode}
                                        type="button"
                                        onClick={() => handleSetVisualizerBackgroundMode(bgMode)}
                                        className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-left text-xs font-medium transition-all ${active ? itemActive : itemIdle}`}
                                    >
                                        <span className="shrink-0 opacity-90">
                                            <BackgroundModeGlyph mode={bgMode} size={15} />
                                        </span>
                                        <span className="truncate">{getVisualizerBackgroundModeLabel(bgMode, t)}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </section>

                    {hasStyleQuickControls && (
                        <section>
                            <h3 className={`text-[11px] uppercase tracking-[0.14em] font-semibold mb-2 ${subtleText}`}>
                                {t('visualizerEdition.styleOptions')}
                            </h3>
                            <div className="flex flex-wrap gap-2">
                                {styleQuickControls}
                            </div>
                        </section>
                    )}

                    {hasStyleSettingsPanel && (
                        <section className="rounded-xl border border-current/10 overflow-hidden">
                            <div className="flex items-center justify-between px-3 py-2">
                                <button
                                    type="button"
                                    onClick={() => setAdvancedOpen(prev => !prev)}
                                    className="flex items-center gap-2 text-xs font-semibold tracking-wide text-left flex-1"
                                >
                                    <SlidersHorizontal className="w-3.5 h-3.5 opacity-80" />
                                    <span>{t('visualizerEdition.advancedSettings')}</span>
                                    <ChevronDown className={`w-3.5 h-3.5 opacity-70 transition-transform ${advancedOpen ? 'rotate-180' : ''}`} />
                                </button>
                                {styleTuning && (
                                    <button
                                        type="button"
                                        onClick={resetStyleTuning}
                                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${itemIdle}`}
                                        title={t('visualizerEdition.resetStyleDefaults')}
                                    >
                                        <RotateCcw className="w-3 h-3" />
                                        <span>{t('visualizerEdition.resetStyleDefaults')}</span>
                                    </button>
                                )}
                            </div>
                            {advancedOpen && (
                                <div className="px-3 pb-3 pt-1 border-t border-current/10 space-y-3">
                                    {styleSettingsPanel}
                                </div>
                            )}
                        </section>
                    )}

                    {hasBgQuickControls && (
                        <section>
                            <h3 className={`text-[11px] uppercase tracking-[0.14em] font-semibold mb-2 ${subtleText}`}>
                                {t('visualizerEdition.backgroundOptions')}
                            </h3>
                            <div className="flex flex-wrap gap-2">
                                {backgroundQuickControls}
                            </div>
                        </section>
                    )}

                    <section className="grid grid-cols-2 gap-3 pt-1">
                        <div>
                            <h3 className={`text-[11px] uppercase tracking-[0.14em] font-semibold mb-2 ${subtleText}`}>
                                {t('visualizerEdition.textSize')}
                            </h3>
                            <div className="flex gap-1">
                                {FONT_SCALE_PRESETS.map(preset => {
                                    const active = Math.abs(lyricsFontScale - preset.value) < 0.03;
                                    return (
                                        <button
                                            key={preset.label}
                                            type="button"
                                            onClick={() => handleSetLyricsFontScale(preset.value)}
                                            className={`flex-1 py-1.5 rounded-lg border text-[11px] font-medium transition-colors ${active ? itemActive : itemIdle}`}
                                        >
                                            {preset.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                        <div>
                            <h3 className={`text-[11px] uppercase tracking-[0.14em] font-semibold mb-2 ${subtleText}`}>
                                {t('visualizerEdition.language')}
                            </h3>
                            <div className="flex gap-1">
                                {LANGUAGE_OPTIONS.map(option => {
                                    const active = currentLang === option.code;
                                    return (
                                        <button
                                            key={option.code}
                                            type="button"
                                            onClick={() => handleLanguageChange(option.code)}
                                            className={`flex-1 py-1.5 rounded-lg border text-[11px] font-medium transition-colors ${active ? itemActive : itemIdle}`}
                                        >
                                            {option.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </section>
                </div>

                <div className={`px-4 py-2.5 border-t border-current/10 text-[11px] flex items-center justify-between ${subtleText}`}>
                    <span>{t('visualizerEdition.shortcutHint')}</span>
                </div>
            </aside>
        </SettingsKitThemeContext.Provider>
    );
};

export default VisualizerStyleDrawer;
