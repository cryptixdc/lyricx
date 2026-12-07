import React from 'react';
import { Group, Row, Segmented, type SettingsGroupDef } from '../../modal/settings/kit';
import type { VisualizerSettingsPanelProps } from '../definition';
import { SliderRow, times, ToggleRow } from '../panelRows';
import LyricRenderQualityRows from '../renderQuality/LyricRenderQualityRows';
import { CRT_LIMITS, CRT_PHOSPHOR_PALETTES, DEFAULT_CRT_TUNING, type CrtNumberKey, type CrtPhosphorPalette, type CrtTuning } from './types';

// src/components/visualizer/crt/CrtSettingsPanel.tsx
// Settings controls for the Retro CRT visualizer built from the shared settings kit.

const CRT_GROUP: SettingsGroupDef = { id: 'vis-crt', titleKey: 'options.crtSettings' };
const CRT_OPTICS_GROUP: SettingsGroupDef = { id: 'vis-crt-optics', titleKey: 'options.crtOpticsSection' };
const CRT_RENDER_GROUP: SettingsGroupDef = { id: 'vis-crt-render', titleKey: 'options.lyricRenderSection' };

const PALETTE_LABEL_KEYS: Record<CrtPhosphorPalette, string> = {
    green: 'options.crtPaletteGreen',
    amber: 'options.crtPaletteAmber',
    'rgb-broadcast': 'options.crtPaletteRgb',
    theme: 'options.crtPaletteTheme',
};

const OPTICS_SLIDERS: [key: CrtNumberKey, labelKey: string][] = [
    ['scanlineIntensity', 'options.crtScanlineIntensity'],
    ['curvature', 'options.crtCurvature'],
    ['chromaticAberration', 'options.crtChromaticAberration'],
    ['glitchReactivity', 'options.crtGlitchReactivity'],
];

const CrtSettingsPanel: React.FC<VisualizerSettingsPanelProps<CrtTuning>> = ({
    t,
    tuning,
    onTuningChange,
    onSliderPointerDown,
    onSliderCommit,
}) => {
    const resolved = tuning ?? DEFAULT_CRT_TUNING;
    return (
        <>
            <Group def={CRT_GROUP}>
                <Row label={t('options.crtPalette')}>
                    <Segmented
                        value={resolved.palette}
                        options={CRT_PHOSPHOR_PALETTES.map(palette => ({
                            value: palette,
                            label: t(PALETTE_LABEL_KEYS[palette]),
                        }))}
                        onChange={(palette) => onTuningChange({ palette })}
                    />
                </Row>
                <ToggleRow
                    label={t('options.crtShowBroadcastHud')}
                    checked={resolved.showBroadcastHud}
                    onChange={(showBroadcastHud) => onTuningChange({ showBroadcastHud })}
                />
            </Group>

            <Group def={CRT_OPTICS_GROUP}>
                {OPTICS_SLIDERS.map(([key, labelKey]) => (
                    <SliderRow
                        key={key}
                        label={t(labelKey)}
                        value={resolved[key]}
                        min={CRT_LIMITS[key].min}
                        max={CRT_LIMITS[key].max}
                        step={0.05}
                        format={times}
                        onChange={(value) => onTuningChange({ [key]: value })}
                        onDragStart={onSliderPointerDown}
                        onDragEnd={onSliderCommit}
                    />
                ))}
            </Group>

            <Group def={CRT_RENDER_GROUP}>
                <LyricRenderQualityRows
                    value={resolved.render}
                    onChange={patch => onTuningChange({ render: { ...resolved.render, ...patch } })}
                    antialias={false}
                />
            </Group>
        </>
    );
};

export default CrtSettingsPanel;
