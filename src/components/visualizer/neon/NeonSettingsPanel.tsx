import React from 'react';
import { Group, Row, Segmented, type SettingsGroupDef } from '../../modal/settings/kit';
import type { VisualizerSettingsPanelProps } from '../definition';
import { SliderRow, times, ToggleRow } from '../panelRows';
import LyricRenderQualityRows from '../renderQuality/LyricRenderQualityRows';
import {
    DEFAULT_NEON_TUNING,
    NEON_LIMITS,
    NEON_PALETTES,
    type NeonNumberKey,
    type NeonPalette,
    type NeonTuning,
} from './types';

// src/components/visualizer/neon/NeonSettingsPanel.tsx
// Settings controls for the Neon gas-discharge visualizer built from the shared settings kit.

const NEON_GROUP: SettingsGroupDef = { id: 'vis-neon', titleKey: 'options.neonSettings' };
const NEON_OPTICS_GROUP: SettingsGroupDef = { id: 'vis-neon-optics', titleKey: 'options.neonOpticsSection' };
const NEON_RENDER_GROUP: SettingsGroupDef = { id: 'vis-neon-render', titleKey: 'options.lyricRenderSection' };

const PALETTE_LABEL_KEYS: Record<NeonPalette, string> = {
    cyber: 'options.neonPaletteCyber',
    synthwave: 'options.neonPaletteSynthwave',
    toxic: 'options.neonPaletteToxic',
    theme: 'options.neonPaletteTheme',
};

const OPTICS_SLIDERS: [key: NeonNumberKey, labelKey: string][] = [
    ['tubeGlow', 'options.neonTubeGlow'],
    ['pulseIntensity', 'options.neonPulseIntensity'],
    ['laserSpeed', 'options.neonLaserSpeed'],
];

const NeonSettingsPanel: React.FC<VisualizerSettingsPanelProps<NeonTuning>> = ({
    t,
    tuning,
    onTuningChange,
    onSliderPointerDown,
    onSliderCommit,
}) => {
    const resolved = tuning ?? DEFAULT_NEON_TUNING;
    return (
        <>
            <Group def={NEON_GROUP}>
                <Row label={t('options.neonPalette')}>
                    <Segmented
                        value={resolved.palette}
                        options={NEON_PALETTES.map(palette => ({
                            value: palette,
                            label: t(PALETTE_LABEL_KEYS[palette]),
                        }))}
                        onChange={(palette) => onTuningChange({ palette })}
                    />
                </Row>
                <ToggleRow
                    label={t('options.neonTubeOutline')}
                    checked={resolved.tubeOutline}
                    onChange={(tubeOutline) => onTuningChange({ tubeOutline })}
                />
                <ToggleRow
                    label={t('options.neonLaserHorizon')}
                    checked={resolved.laserHorizon}
                    onChange={(laserHorizon) => onTuningChange({ laserHorizon })}
                />
            </Group>

            <Group def={NEON_OPTICS_GROUP}>
                {OPTICS_SLIDERS.map(([key, labelKey]) => (
                    <SliderRow
                        key={key}
                        label={t(labelKey)}
                        value={resolved[key]}
                        min={NEON_LIMITS[key].min}
                        max={NEON_LIMITS[key].max}
                        step={0.05}
                        format={times}
                        onChange={(value) => onTuningChange({ [key]: value })}
                        onDragStart={onSliderPointerDown}
                        onDragEnd={onSliderCommit}
                    />
                ))}
            </Group>

            <Group def={NEON_RENDER_GROUP}>
                <LyricRenderQualityRows
                    value={resolved.render}
                    onChange={patch => onTuningChange({ render: { ...resolved.render, ...patch } })}
                />
            </Group>
        </>
    );
};

export default NeonSettingsPanel;
