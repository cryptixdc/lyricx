import React from 'react';
import { Monitor, Zap } from 'lucide-react';
import { cycleValue, QuickControlChip, QuickControlToggle } from '../../shared/QuickControlChip';
import { defineVisualizer, type VisualizerQuickControlsProps } from '../definition';
import crtTuning from './tuning';
import { CRT_PHOSPHOR_PALETTES, type CrtPhosphorPalette, type CrtTuning } from './types';

const VisualizerCrt = React.lazy(() => import('./VisualizerCrt'));
const CrtSettingsPanel = React.lazy(() => import('./CrtSettingsPanel'));

// src/components/visualizer/crt/entry.tsx
// Registers the Retro CRT broadcast & arcade motion-graphics visualizer.

const PALETTE_LABEL_KEYS: Record<CrtPhosphorPalette, string> = {
    green: 'options.crtPaletteGreen',
    amber: 'options.crtPaletteAmber',
    'rgb-broadcast': 'options.crtPaletteRgb',
    theme: 'options.crtPaletteTheme',
};

export default defineVisualizer({
    mode: 'crt',
    order: 28,
    labelKey: 'ui.visualizerCrt',
    labelFallback: 'Retro CRT',
    previewSeed: 'crt',
    previewStartOffset: 12,
    glyph: (
        <>
            <rect x="3" y="4.5" width="18" height="13" rx="2.5" />
            <path d="M7.5 20h9M10 17.5v2.5M14 17.5v2.5" />
            <path d="M7 9.5h10M7 12.5h6" opacity="0.65" />
        </>
    ),
    command: {
        title: 'Visualizer: Retro CRT',
        description: 'Switch to the Retro CRT broadcast monitor visualizer',
        keywords: [
            'crt',
            'monitor',
            'scanlines',
            'phosphor',
            'broadcast',
            'vhs',
            'arcade',
            'television',
            'glitch',
            '复古电视',
            '显示器',
            '扫描线',
            '荧光粉',
            '广播',
            '街机',
        ],
    },
    background: false,
    render: props => <VisualizerCrt {...props} crtTuning={crtTuning.read(props.visualizerTunings)} />,
    renderSettingsPanel: props => (
        <React.Suspense fallback={null}>
            <CrtSettingsPanel {...props} />
        </React.Suspense>
    ),
    renderQuickControls: ({ tuning, onTuningChange, t }: VisualizerQuickControlsProps<CrtTuning>) => {
        const paletteLabel = t(PALETTE_LABEL_KEYS[tuning.palette]);
        return (
            <>
                <QuickControlChip
                    label={paletteLabel}
                    title={`${t('options.crtPalette')}: ${paletteLabel}`}
                    onClick={() => onTuningChange({ palette: cycleValue(CRT_PHOSPHOR_PALETTES, tuning.palette) })}
                />
                <QuickControlToggle
                    active={tuning.glitchReactivity > 0}
                    label={t('options.crtGlitchReactivity')}
                    onToggle={() => onTuningChange({ glitchReactivity: tuning.glitchReactivity > 0 ? 0 : 1 })}
                >
                    <Zap size={14} />
                </QuickControlToggle>
                <QuickControlToggle
                    active={tuning.showBroadcastHud}
                    label={t('options.crtShowBroadcastHud')}
                    onToggle={() => onTuningChange({ showBroadcastHud: !tuning.showBroadcastHud })}
                >
                    <Monitor size={14} />
                </QuickControlToggle>
            </>
        );
    },
});
