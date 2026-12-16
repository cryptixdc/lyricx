import React from 'react';
import { Compass, Flame, Waves } from 'lucide-react';
import { BEAT_EFFECT_IDS } from '../../../services/beatFx/beatEffects';
import { cycleValue, QuickControlChip, QuickControlToggle } from '../../shared/QuickControlChip';
import { defineVisualizer, type VisualizerQuickControlsProps } from '../definition';
import alleppeyTuning from './tuning';
import {
    ALLEPPEY_PALETTES,
    ALLEPPEY_QUALITY_LEVELS,
    type AlleppeyPalette,
    type AlleppeyQuality,
    type AlleppeyTuning,
} from './types';

const VisualizerAlleppey = React.lazy(() => import('./VisualizerAlleppey'));
const AlleppeySettingsPanel = React.lazy(() => import('./AlleppeySettingsPanel'));

// src/components/visualizer/alleppey/entry.tsx
// Registers the Alappuzha Backwaters Three.js visualizer: planar mirror lagoon reflections,
// Kettuvallam houseboats, instanced Kerala coconut palms & riverside homes, 4 atmospheric presets,
// bass-reactive rain ripples, floating oil lanterns, and Malayalam/multilingual lantern lyrics.

const PALETTE_LABEL_KEYS: Record<AlleppeyPalette, string> = {
    goldenHour: 'options.alleppeyPaletteGoldenHour',
    monsoon: 'options.alleppeyPaletteMonsoon',
    lantern: 'options.alleppeyPaletteLantern',
    dawn: 'options.alleppeyPaletteDawn',
};

const QUALITY_LABEL_KEYS: Record<AlleppeyQuality, string> = {
    auto: 'options.alleppeyQualityAuto',
    low: 'options.alleppeyQualityLow',
    medium: 'options.alleppeyQualityMedium',
    high: 'options.alleppeyQualityHigh',
};

export default defineVisualizer({
    mode: 'alleppey',
    order: 26.8,
    labelKey: 'ui.visualizerAlleppey',
    labelFallback: 'Alappuzha Backwaters',
    previewSeed: 'alleppey',
    previewStartOffset: 6,
    usesWordSegmentation: true,
    glyph: (
        <>
            <path d="M3 16c2.5-1.4 5-1.4 7.5 0s5 1.4 7.5 0 3-1 3-1" />
            <path d="M5 13h11l2-2.5H7z" />
            <path d="M12 10.5V7c0-1.5 2-2.5 3.5-2" />
        </>
    ),
    command: {
        title: 'Visualizer: Alappuzha Backwaters',
        description: 'Switch to Alappuzha Backwaters planar reflection lagoon, kettuvallam houseboat, palms & riverside homes',
        keywords: [
            'alleppey',
            'alappuzha',
            'vembanad',
            'kayal',
            'backwaters',
            'houseboat',
            'kettuvallam',
            'kerala',
            'monsoon',
            'golden hour',
            'lantern',
            '阿勒佩',
            '回水',
            '喀拉拉',
            '船屋',
        ],
    },
    beatEffects: [{
        id: BEAT_EFFECT_IDS.alleppeyWaterRipple,
        nameKey: 'options.beatEffect_alleppeyWaterRipple',
        descKey: 'options.beatEffect_alleppeyWaterRippleDesc',
        source: 'beats',
    }],
    render: props => <VisualizerAlleppey {...props} alleppeyTuning={alleppeyTuning.read(props.visualizerTunings)} />,
    renderSettingsPanel: props => (
        <React.Suspense fallback={null}>
            <AlleppeySettingsPanel {...props} />
        </React.Suspense>
    ),
    renderQuickControls: ({ tuning, onTuningChange, t }: VisualizerQuickControlsProps<AlleppeyTuning>) => {
        const resolved = alleppeyTuning.storage?.read ? alleppeyTuning.storage.read(tuning) : tuning;
        const paletteLabel = t(PALETTE_LABEL_KEYS[resolved.palette]);
        const qualityLabel = t(QUALITY_LABEL_KEYS[resolved.quality]);
        return (
            <>
                <QuickControlChip
                    label={paletteLabel}
                    title={`${t('options.alleppeyPalette')}: ${paletteLabel}`}
                    onClick={() => onTuningChange({ palette: cycleValue(ALLEPPEY_PALETTES, resolved.palette) })}
                />
                <QuickControlToggle
                    active={resolved.showLyricReflection}
                    label={t('options.alleppeyShowLyricReflection')}
                    onToggle={() => onTuningChange({ showLyricReflection: !resolved.showLyricReflection })}
                >
                    <Waves size={14} />
                </QuickControlToggle>
                <QuickControlToggle
                    active={resolved.lanternGlow > 0.1}
                    label={t('options.alleppeyLanternGlow')}
                    onToggle={() => onTuningChange({ lanternGlow: resolved.lanternGlow > 0.1 ? 0 : 1.0 })}
                >
                    <Flame size={14} />
                </QuickControlToggle>
                <QuickControlToggle
                    active={resolved.cameraDrift > 0.1}
                    label={t('options.alleppeyCameraDrift')}
                    onToggle={() => onTuningChange({ cameraDrift: resolved.cameraDrift > 0.1 ? 0 : 1.0 })}
                >
                    <Compass size={14} />
                </QuickControlToggle>
                <QuickControlChip
                    label={qualityLabel}
                    title={`${t('options.alleppeyQuality')}: ${qualityLabel}`}
                    onClick={() => onTuningChange({ quality: cycleValue(ALLEPPEY_QUALITY_LEVELS, resolved.quality) })}
                />
            </>
        );
    },
});
