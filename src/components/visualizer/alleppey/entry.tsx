import React from 'react';
import { Flame, Frame, Waves } from 'lucide-react';
import { cycleValue, QuickControlChip, QuickControlToggle } from '../../shared/QuickControlChip';
import { defineVisualizer, type VisualizerQuickControlsProps } from '../definition';
import alleppeyTuning from './tuning';
import { ALLEPPEY_PALETTES, type AlleppeyPalette, type AlleppeyTuning } from './types';

const VisualizerAlleppey = React.lazy(() => import('./VisualizerAlleppey'));
const AlleppeySettingsPanel = React.lazy(() => import('./AlleppeySettingsPanel'));

// src/components/visualizer/alleppey/entry.tsx
// Registers Alleppey Backwaters 3D monsoon lagoon visualizer: planar real-time water reflections,
// wind-swaying coconut palms, drifting Kettuvallam houseboat, bass rain ripples, floating oil lanterns,
// and lantern-gliding lyrics with golden droplet shockwaves.

const PALETTE_LABEL_KEYS: Record<AlleppeyPalette, string> = {
    monsoon: 'options.alleppeyPaletteMonsoon',
    lantern: 'options.alleppeyPaletteLantern',
    emerald: 'options.alleppeyPaletteEmerald',
    midnight: 'options.alleppeyPaletteMidnight',
    theme: 'options.alleppeyPaletteTheme',
};

export default defineVisualizer({
    mode: 'alleppey',
    order: 26.8,
    labelKey: 'ui.visualizerAlleppey',
    labelFallback: 'Alleppey Backwaters',
    previewSeed: 'alleppey',
    previewStartOffset: 6,
    glyph: (
        <>
            <path d="M3 16c2.5-1.4 5-1.4 7.5 0s5 1.4 7.5 0 3-1 3-1" />
            <path d="M5 13h11l2-2.5H7z" />
            <path d="M12 10.5V7c0-1.5 2-2.5 3.5-2" />
        </>
    ),
    command: {
        title: 'Visualizer: Alleppey Backwaters',
        description: 'Switch to Alleppey Backwaters 3D reflection lagoon, houseboat, palms & floating lanterns',
        keywords: [
            'alleppey',
            'alappuzha',
            'backwaters',
            'houseboat',
            'kettuvallam',
            'kerala',
            'monsoon',
            'lantern',
            '阿勒佩',
            '回水',
            '喀拉拉',
            '船屋',
        ],
    },
    render: props => <VisualizerAlleppey {...props} alleppeyTuning={alleppeyTuning.read(props.visualizerTunings)} />,
    renderSettingsPanel: props => (
        <React.Suspense fallback={null}>
            <AlleppeySettingsPanel {...props} />
        </React.Suspense>
    ),
    renderQuickControls: ({ tuning, onTuningChange, t }: VisualizerQuickControlsProps<AlleppeyTuning>) => {
        const paletteLabel = t(PALETTE_LABEL_KEYS[tuning.palette]);
        return (
            <>
                <QuickControlChip
                    label={paletteLabel}
                    title={`${t('options.alleppeyPalette')}: ${paletteLabel}`}
                    onClick={() => onTuningChange({ palette: cycleValue(ALLEPPEY_PALETTES, tuning.palette) })}
                />
                <QuickControlToggle
                    active={tuning.backwaterFrame}
                    label={t('options.alleppeyBackwaterFrame')}
                    onToggle={() => onTuningChange({ backwaterFrame: !tuning.backwaterFrame })}
                >
                    <Frame size={14} />
                </QuickControlToggle>
                <QuickControlToggle
                    active={tuning.lanternGlow > 0.1}
                    label={t('options.alleppeyLanternGlow')}
                    onToggle={() => onTuningChange({ lanternGlow: tuning.lanternGlow > 0.1 ? 0 : 1.1 })}
                >
                    <Flame size={14} />
                </QuickControlToggle>
                <QuickControlToggle
                    active={tuning.showHouseboat}
                    label={t('options.alleppeyShowHouseboat')}
                    onToggle={() => onTuningChange({ showHouseboat: !tuning.showHouseboat })}
                >
                    <Waves size={14} />
                </QuickControlToggle>
            </>
        );
    },
    usesWordSegmentation: true,
});
