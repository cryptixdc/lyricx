import React from 'react';
import { Sparkles } from 'lucide-react';
import { cycleValue, QuickControlChip, QuickControlToggle } from '../../shared/QuickControlChip';
import { defineVisualizer, type VisualizerQuickControlsProps } from '../definition';
import neonTuning from './tuning';
import { NEON_PALETTES, type NeonPalette, type NeonTuning } from './types';

const VisualizerNeon = React.lazy(() => import('./VisualizerNeon'));
const NeonSettingsPanel = React.lazy(() => import('./NeonSettingsPanel'));

// src/components/visualizer/neon/entry.tsx
// Registers the additive gas-discharge Neon lyric visualizer.

const PALETTE_LABEL_KEYS: Record<NeonPalette, string> = {
    cyber: 'options.neonPaletteCyber',
    synthwave: 'options.neonPaletteSynthwave',
    toxic: 'options.neonPaletteToxic',
    theme: 'options.neonPaletteTheme',
};

export default defineVisualizer({
    mode: 'neon',
    order: 29.2,
    labelKey: 'ui.visualizerNeon',
    labelFallback: 'Neon',
    previewSeed: 'neon',
    previewStartOffset: 8,
    glyph: (
        <>
            <rect x="3" y="5" width="18" height="14" rx="4" />
            <path d="M7.5 15V9l4 6V9" />
            <path d="M14.5 9l2.5 3-2.5 3" />
        </>
    ),
    command: {
        title: 'Visualizer: Neon',
        description: 'Switch to the gas-discharge Neon tube & laser-horizon visualizer',
        keywords: [
            'neon',
            'laser',
            'glow',
            'tube',
            'cyber',
            'synthwave',
            '霓虹',
            '激光',
            '灯管',
        ],
    },
    background: false,
    render: props => <VisualizerNeon {...props} neonTuning={neonTuning.read(props.visualizerTunings)} />,
    renderSettingsPanel: props => (
        <React.Suspense fallback={null}>
            <NeonSettingsPanel {...props} />
        </React.Suspense>
    ),
    renderQuickControls: ({ tuning, onTuningChange, t }: VisualizerQuickControlsProps<NeonTuning>) => {
        const paletteLabel = t(PALETTE_LABEL_KEYS[tuning.palette]);
        return (
            <>
                <QuickControlChip
                    label={paletteLabel}
                    title={`${t('options.neonPalette')}: ${paletteLabel}`}
                    onClick={() => onTuningChange({ palette: cycleValue(NEON_PALETTES, tuning.palette) })}
                />
                <QuickControlToggle
                    active={tuning.laserHorizon}
                    label={t('options.neonLaserHorizon')}
                    onToggle={() => onTuningChange({ laserHorizon: !tuning.laserHorizon })}
                >
                    <Sparkles size={14} />
                </QuickControlToggle>
            </>
        );
    },
});
