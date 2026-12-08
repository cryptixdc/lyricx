import React, { useState } from 'react';
import { RotateCcw, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
    VISUALIZER_BACKGROUND_REGISTRY,
    getVisualizerBackgroundModeLabel,
    getVisualizerBackgroundRegistryEntry,
} from '../components/visualizer/backgrounds/registry';
import type { VisualizerBackgroundConfig } from '../components/visualizer/backgrounds/definition';
import { BackgroundModeGlyph, VisualizerModeGlyph } from '../components/visualizer/modeGlyphs';
import {
    VISUALIZER_REGISTRY,
    getVisualizerModeLabel,
    getVisualizerRegistryEntry,
} from '../components/visualizer/registry';
import {
    backgroundTuningActions,
    getVisualizerTuning,
    type VisualizerTuningBundle,
} from '../components/visualizer/tuningRegistry';
import type { VisualizerTuningSettings } from '../components/visualizer/tuningDefinition';
import {
    SettingsKitThemeContext,
    kitMotionTokens,
    settingsTokens,
    useKitReducedMotion,
} from '../components/modal/settings/kit';
import { resolveVisualizerBackgroundMode } from '../stores/visualizerSettingsPersistence';
import { useThemeSettingsStore } from '../stores/useThemeSettingsStore';
import { useVisualizerSettingsStore } from '../stores/useVisualizerSettingsStore';
import type { Theme, VisualizerBackgroundMode, VisualizerMode } from '../types';

// src/mobile/MobileVisualizerSheet.tsx
// Full 19-visualizer picker, animated background selector, and style tuning sheet for mobile Stage.

interface MobileVisualizerSheetProps {
    open: boolean;
    onClose: () => void;
    theme: Theme;
    visualizerMode: VisualizerMode;
    visualizerTunings: VisualizerTuningBundle;
    backgroundConfig: VisualizerBackgroundConfig;
}

export const MobileVisualizerSheet: React.FC<MobileVisualizerSheetProps> = ({
    open,
    onClose,
    theme,
    visualizerMode,
    visualizerTunings,
    backgroundConfig,
}) => {
    const { t } = useTranslation();
    const [activeSection, setActiveSection] = useState<'styles' | 'backgrounds' | 'tune'>('styles');
    const kitReducedMotion = useKitReducedMotion();

    const handleSetVisualizerMode = useVisualizerSettingsStore(s => s.handleSetVisualizerMode);
    const visualizerOpacity = useVisualizerSettingsStore(s => s.visualizerOpacity);
    const handleSetVisualizerOpacity = useVisualizerSettingsStore(s => s.handleSetVisualizerOpacity);
    const backgroundOpacity = useVisualizerSettingsStore(s => s.backgroundOpacity);
    const handleSetBackgroundOpacity = useVisualizerSettingsStore(s => s.handleSetBackgroundOpacity);
    const visualizerBackgroundMode = useVisualizerSettingsStore(s => s.visualizerBackgroundMode);
    const handleSetVisualizerBackgroundMode = useVisualizerSettingsStore(s => s.handleSetVisualizerBackgroundMode);
    const handleResetVisualizerBackgroundMode = useVisualizerSettingsStore(s => s.handleResetVisualizerBackgroundMode);
    const useCoverColorBg = useThemeSettingsStore(s => s.useCoverColorBg);
    const handleToggleCoverColorBg = useThemeSettingsStore(s => s.handleToggleCoverColorBg);

    if (!open) return null;

    const isDaylight = false;
    const storeState = useVisualizerSettingsStore.getState();
    const storeRecord = storeState as unknown as Record<string, unknown>;
    const uiSettings = storeState as unknown as VisualizerTuningSettings;

    const effectiveBgMode = resolveVisualizerBackgroundMode(visualizerBackgroundMode, visualizerMode);
    const styleEntry = getVisualizerRegistryEntry(visualizerMode);
    const styleTuning = getVisualizerTuning(visualizerMode);
    const styleTuningValue = styleTuning?.read(visualizerTunings);

    const updateStyleTuning = (patch: Record<string, unknown>) => {
        const setterKey = styleTuning?.settingsSetterKey;
        const setter = setterKey ? storeRecord[setterKey] : undefined;
        if (typeof setter === 'function') {
            (setter as (nextPatch: Record<string, unknown>) => void)(patch);
        }
    };

    const resetStyleTuning = () => {
        const resetKey = styleTuning?.settingsResetterKey;
        if (!resetKey) return;
        const resetter = storeRecord[resetKey];
        if (typeof resetter === 'function') {
            (resetter as () => void)();
        }
    };

    const styleQuickControls = styleEntry.renderQuickControls?.({
        t,
        isDaylight,
        theme,
        tuning: styleTuningValue,
        onTuningChange: updateStyleTuning,
        settings: uiSettings,
    });

    const styleSettingsPanel = styleEntry.renderSettingsPanel?.({
        t,
        isDaylight,
        theme,
        controlCardBg: 'bg-white/5 border-white/10',
        rangeInputClass: 'w-full h-1.5 rounded-lg appearance-none cursor-pointer accent-cyan-400 bg-current/15',
        tuning: styleTuningValue,
        onTuningChange: updateStyleTuning,
        settings: uiSettings,
    });

    const backgroundQuickControls = getVisualizerBackgroundRegistryEntry(effectiveBgMode).renderQuickControls?.({
        config: {
            ...backgroundConfig,
            common: { ...backgroundConfig.common, useCoverColorBg },
        },
        actions: {
            common: {
                onCoverColorChange: handleToggleCoverColorBg,
                onDisableVignetteChange: storeState.handleToggleDisableVisualizerVignette,
            },
            ...backgroundTuningActions(storeRecord),
        },
        t,
        isDaylight,
        theme,
    });

    const sheetStyle = {
        paddingBottom: 'max(16px, env(safe-area-inset-bottom))',
        '--text-primary': '#f4f7ff',
        ...settingsTokens(isDaylight, theme),
        ...kitMotionTokens(kitReducedMotion),
    } as React.CSSProperties;

    return (
        <SettingsKitThemeContext.Provider value={{ isDaylight, theme }}>
            <div
                className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex flex-col justify-end"
                onClick={onClose}
            >
                <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-h-[82vh] flex flex-col rounded-t-3xl border-t border-white/15 bg-[#090912] text-zinc-100 shadow-2xl overflow-hidden"
                    style={sheetStyle}
                >
                    <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
                        <div className="flex items-center gap-2">
                            <Sparkles className="w-4 h-4 text-cyan-300" />
                            <span className="text-sm font-bold text-white">
                                Visualizer Studio (All {VISUALIZER_REGISTRY.length})
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-1.5 rounded-full bg-white/10 text-zinc-300"
                            aria-label="Close studio sheet"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 px-4 pt-3 pb-2 shrink-0">
                        {[
                            { id: 'styles' as const, label: `Styles (${VISUALIZER_REGISTRY.length})` },
                            { id: 'backgrounds' as const, label: 'Backgrounds' },
                            { id: 'tune' as const, label: 'Style Tuning' },
                        ].map(item => (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => setActiveSection(item.id)}
                                className={`py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                                    activeSection === item.id
                                        ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-200'
                                        : 'border-white/10 bg-white/[0.03] text-zinc-400'
                                }`}
                            >
                                {item.label}
                            </button>
                        ))}
                    </div>

                    <div className="flex-1 overflow-y-auto px-4 py-2 space-y-3">
                        {activeSection === 'styles' && (
                            <div className="grid grid-cols-3 gap-2">
                                {VISUALIZER_REGISTRY.map(style => {
                                    const selected = style.mode === visualizerMode;
                                    return (
                                        <button
                                            key={style.mode}
                                            type="button"
                                            onClick={() => handleSetVisualizerMode(style.mode)}
                                            className={`flex flex-col items-start gap-1.5 p-2.5 rounded-2xl border text-left transition-colors ${
                                                selected
                                                    ? 'border-cyan-400 bg-cyan-500/15 text-white'
                                                    : 'border-white/10 bg-white/[0.03] text-zinc-300'
                                            }`}
                                        >
                                            <span className={selected ? 'text-cyan-300' : 'text-zinc-400'}>
                                                <VisualizerModeGlyph mode={style.mode} size={16} />
                                            </span>
                                            <span className="text-xs font-semibold leading-tight truncate w-full">
                                                {getVisualizerModeLabel(style.mode, t)}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        {activeSection === 'backgrounds' && (
                            <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs text-zinc-400">Active Style Background</span>
                                    <button
                                        type="button"
                                        onClick={handleResetVisualizerBackgroundMode}
                                        className="text-xs text-cyan-300 underline"
                                    >
                                        Use style default
                                    </button>
                                </div>
                                <div className="grid grid-cols-3 gap-2">
                                    {VISUALIZER_BACKGROUND_REGISTRY.map(bg => {
                                        const selected = bg.mode === effectiveBgMode;
                                        return (
                                            <button
                                                key={bg.mode}
                                                type="button"
                                                onClick={() => handleSetVisualizerBackgroundMode(bg.mode as VisualizerBackgroundMode)}
                                                className={`flex flex-col items-start gap-1.5 p-2.5 rounded-2xl border text-left ${
                                                    selected
                                                        ? 'border-violet-400 bg-violet-500/20 text-white'
                                                        : 'border-white/10 bg-white/[0.03] text-zinc-300'
                                                }`}
                                            >
                                                <span className={selected ? 'text-violet-300' : 'text-zinc-400'}>
                                                    <BackgroundModeGlyph mode={bg.mode as VisualizerBackgroundMode} size={16} />
                                                </span>
                                                <span className="text-xs font-semibold truncate w-full">
                                                    {getVisualizerBackgroundModeLabel(bg.mode as VisualizerBackgroundMode, t)}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 space-y-2">
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="text-zinc-300">Background opacity</span>
                                        <span className="font-mono text-cyan-300">{Math.round(backgroundOpacity * 100)}%</span>
                                    </div>
                                    <input
                                        type="range"
                                        min={10}
                                        max={100}
                                        value={Math.round(backgroundOpacity * 100)}
                                        onChange={(e) => handleSetBackgroundOpacity(Number(e.target.value) / 100)}
                                        className="w-full accent-cyan-400"
                                    />
                                </div>
                                {backgroundQuickControls && (
                                    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 flex flex-wrap gap-2">
                                        {backgroundQuickControls}
                                    </div>
                                )}
                            </div>
                        )}

                        {activeSection === 'tune' && (
                            <div className="space-y-3">
                                <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
                                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                                        <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-300" />
                                        {getVisualizerModeLabel(visualizerMode, t)}
                                    </span>
                                    {styleTuning && (
                                        <button
                                            type="button"
                                            onClick={resetStyleTuning}
                                            className="inline-flex items-center gap-1 text-xs text-zinc-300 px-2 py-1 rounded-lg bg-white/10"
                                        >
                                            <RotateCcw className="w-3 h-3" /> Reset
                                        </button>
                                    )}
                                </div>

                                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 space-y-2">
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="text-zinc-300">Lyric Stage Opacity</span>
                                        <span className="font-mono text-cyan-300">{Math.round(visualizerOpacity * 100)}%</span>
                                    </div>
                                    <input
                                        type="range"
                                        min={25}
                                        max={100}
                                        value={Math.round(visualizerOpacity * 100)}
                                        onChange={(e) => handleSetVisualizerOpacity(Number(e.target.value) / 100)}
                                        className="w-full accent-cyan-400"
                                    />
                                </div>

                                {styleQuickControls && (
                                    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 flex flex-wrap gap-2">
                                        {styleQuickControls}
                                    </div>
                                )}

                                {styleSettingsPanel && (
                                    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                                        {styleSettingsPanel}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </SettingsKitThemeContext.Provider>
    );
};
