import React from 'react';
import { Tv } from 'lucide-react';
import { cycleValue, QuickControlChip, QuickControlToggle } from '../../shared/QuickControlChip';
import { defineVisualizer, type VisualizerQuickControlsProps } from '../definition';
import fisheyeTuning from './tuning';
import { FISHEYE_PALETTES, type FisheyePalette, type FisheyeTuning } from './types';

const VisualizerFisheye = React.lazy(() => import('./VisualizerFisheye'));
const FisheyeSettingsPanel = React.lazy(() => import('./FisheyeSettingsPanel'));

// src/components/visualizer/fisheye/entry.tsx
// Registers the Fisheye TV spherical-lens motion-graphics visualizer.

const PALETTE_LABEL_KEYS: Record<FisheyePalette, string> = {
    broadcast: 'options.fisheyePaletteBroadcast',
    vapor: 'options.fisheyePaletteVapor',
    emerald: 'options.fisheyePaletteEmerald',
    theme: 'options.fisheyePaletteTheme',
};

export default defineVisualizer({
    mode: 'fisheye',
    order: 29,
    labelKey: 'ui.visualizerFisheye',
    labelFallback: 'Fisheye TV',
    previewSeed: 'fisheye',
    previewStartOffset: 10,
    glyph: (
        <>
            <rect x="2.5" y="4" width="19" height="14" rx="4.5" />
            <circle cx="12" cy="11" r="4.2" />
            <circle cx="12" cy="11" r="1.4" opacity="0.7" />
            <path d="M8.5 20.5h7" />
        </>
    ),
    command: {
        title: 'Visualizer: Fisheye TV',
        description: 'Switch to the Fisheye TV convex lens & motion-graphics visualizer',
        keywords: [
            'fisheye',
            'tv',
            'lens',
            'wide',
            'motion',
            'stereo',
            'television',
            'channel',
            '鱼眼电视',
            '广角',
            '镜头',
            '动态图形',
        ],
    },
    background: false,
    render: props => <VisualizerFisheye {...props} fisheyeTuning={fisheyeTuning.read(props.visualizerTunings)} />,
    renderSettingsPanel: props => (
        <React.Suspense fallback={null}>
            <FisheyeSettingsPanel {...props} />
        </React.Suspense>
    ),
    renderQuickControls: ({ tuning, onTuningChange, t }: VisualizerQuickControlsProps<FisheyeTuning>) => {
        const paletteLabel = t(PALETTE_LABEL_KEYS[tuning.palette]);
        return (
            <>
                <QuickControlChip
                    label={paletteLabel}
                    title={`${t('options.fisheyePalette')}: ${paletteLabel}`}
                    onClick={() => onTuningChange({ palette: cycleValue(FISHEYE_PALETTES, tuning.palette) })}
                />
                <QuickControlToggle
                    active={tuning.tvFrame}
                    label={t('options.fisheyeTvFrame')}
                    onToggle={() => onTuningChange({ tvFrame: !tuning.tvFrame })}
                >
                    <Tv size={14} />
                </QuickControlToggle>
            </>
        );
    },
});
