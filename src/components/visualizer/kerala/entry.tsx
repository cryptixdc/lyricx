import React from 'react';
import { Frame, Sparkles } from 'lucide-react';
import { cycleValue, QuickControlChip, QuickControlToggle } from '../../shared/QuickControlChip';
import { defineVisualizer, type VisualizerQuickControlsProps } from '../definition';
import keralaTuning from './tuning';
import { KERALA_PALETTES, type KeralaPalette, type KeralaTuning } from './types';

const VisualizerKerala = React.lazy(() => import('./VisualizerKerala'));
const KeralaSettingsPanel = React.lazy(() => import('./KeralaSettingsPanel'));

// src/components/visualizer/kerala/entry.tsx
// Registers the Kerala Munnar misty tea-hills Three.js 3D visualizer: layered Western Ghats tea ridges,
// drifting volumetric light fog, Attukad waterfall, physics fireflies, 3D Neelakurinji blooms & motion-graphics lyrics.

const PALETTE_LABEL_KEYS: Record<KeralaPalette, string> = {
    mist: 'options.keralaPaletteMist',
    neelakurinji: 'options.keralaPaletteNeelakurinji',
    sunrise: 'options.keralaPaletteSunrise',
    monsoon: 'options.keralaPaletteMonsoon',
    theme: 'options.keralaPaletteTheme',
};

export default defineVisualizer({
    mode: 'kerala',
    order: 26.5,
    labelKey: 'ui.visualizerKerala',
    labelFallback: 'Kerala Munnar',
    previewSeed: 'kerala',
    previewStartOffset: 6,
    glyph: (
        <>
            <path d="M3 16l4.5-6 3.5 4 4-6 6 8" />
            <path d="M3 19c3-1.2 6-1.2 9 0s6 1.2 9 0" />
        </>
    ),
    command: {
        title: 'Visualizer: Kerala Munnar',
        description: 'Switch to Kerala Munnar misty tea hills, Neelakurinji blossoms & waterfall stage',
        keywords: [
            'kerala',
            'munnar',
            'neelakurinji',
            'tea hills',
            'mist',
            'western ghats',
            'waterfall',
            'kolukkumalai',
            '喀拉拉',
            '慕那',
            '茶山',
            '云雾',
        ],
    },
    render: props => <VisualizerKerala {...props} keralaTuning={keralaTuning.read(props.visualizerTunings)} />,
    renderSettingsPanel: props => (
        <React.Suspense fallback={null}>
            <KeralaSettingsPanel {...props} />
        </React.Suspense>
    ),
    renderQuickControls: ({ tuning, onTuningChange, t }: VisualizerQuickControlsProps<KeralaTuning>) => {
        const paletteLabel = t(PALETTE_LABEL_KEYS[tuning.palette]);
        return (
            <>
                <QuickControlChip
                    label={paletteLabel}
                    title={`${t('options.keralaPalette')}: ${paletteLabel}`}
                    onClick={() => onTuningChange({ palette: cycleValue(KERALA_PALETTES, tuning.palette) })}
                />
                <QuickControlToggle
                    active={tuning.mountainFrame}
                    label={t('options.keralaMountainFrame')}
                    onToggle={() => onTuningChange({ mountainFrame: !tuning.mountainFrame })}
                >
                    <Frame size={14} />
                </QuickControlToggle>
                <QuickControlToggle
                    active={tuning.fireflyAmount > 0.1}
                    label={t('options.keralaFireflyAmount')}
                    onToggle={() => onTuningChange({ fireflyAmount: tuning.fireflyAmount > 0.1 ? 0 : 1.05 })}
                >
                    <Sparkles size={14} />
                </QuickControlToggle>
            </>
        );
    },
    usesWordSegmentation: true,
});
