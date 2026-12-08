import React from 'react';
import { Group, Row, Segmented, type SettingsGroupDef } from '../../modal/settings/kit';
import type { VisualizerSettingsPanelProps } from '../definition';
import { SliderRow, times, ToggleRow } from '../panelRows';
import LyricRenderQualityRows from '../renderQuality/LyricRenderQualityRows';
import {
    DEFAULT_FISHEYE_TUNING,
    FISHEYE_LIMITS,
    FISHEYE_PALETTES,
    type FisheyeNumberKey,
    type FisheyePalette,
    type FisheyeTuning,
} from './types';

// src/components/visualizer/fisheye/FisheyeSettingsPanel.tsx
// Settings controls for the Fisheye TV visualizer built from the shared settings kit.

const FISHEYE_GROUP: SettingsGroupDef = { id: 'vis-fisheye', titleKey: 'options.fisheyeSettings' };
const FISHEYE_OPTICS_GROUP: SettingsGroupDef = { id: 'vis-fisheye-optics', titleKey: 'options.fisheyeOpticsSection' };
const FISHEYE_RENDER_GROUP: SettingsGroupDef = { id: 'vis-fisheye-render', titleKey: 'options.lyricRenderSection' };

const PALETTE_LABEL_KEYS: Record<FisheyePalette, string> = {
    broadcast: 'options.fisheyePaletteBroadcast',
    vapor: 'options.fisheyePaletteVapor',
    emerald: 'options.fisheyePaletteEmerald',
    theme: 'options.fisheyePaletteTheme',
};

const OPTICS_SLIDERS: [key: FisheyeNumberKey, labelKey: string][] = [
    ['lensStrength', 'options.fisheyeLensStrength'],
    ['chromaticSplit', 'options.fisheyeChromaticSplit'],
    ['scanlineDepth', 'options.fisheyeScanlineDepth'],
    ['motionBounce', 'options.fisheyeMotionBounce'],
];

const FisheyeSettingsPanel: React.FC<VisualizerSettingsPanelProps<FisheyeTuning>> = ({
    t,
    tuning,
    onTuningChange,
    onSliderPointerDown,
    onSliderCommit,
}) => {
    const resolved = tuning ?? DEFAULT_FISHEYE_TUNING;
    return (
        <>
            <Group def={FISHEYE_GROUP}>
                <Row label={t('options.fisheyePalette')}>
                    <Segmented
                        value={resolved.palette}
                        options={FISHEYE_PALETTES.map(palette => ({
                            value: palette,
                            label: t(PALETTE_LABEL_KEYS[palette]),
                        }))}
                        onChange={(palette) => onTuningChange({ palette })}
                    />
                </Row>
                <ToggleRow
                    label={t('options.fisheyeTvFrame')}
                    checked={resolved.tvFrame}
                    onChange={(tvFrame) => onTuningChange({ tvFrame })}
                />
                <ToggleRow
                    label={t('options.fisheyeShowChannelHud')}
                    checked={resolved.showChannelHud}
                    onChange={(showChannelHud) => onTuningChange({ showChannelHud })}
                />
            </Group>

            <Group def={FISHEYE_OPTICS_GROUP}>
                {OPTICS_SLIDERS.map(([key, labelKey]) => (
                    <SliderRow
                        key={key}
                        label={t(labelKey)}
                        value={resolved[key]}
                        min={FISHEYE_LIMITS[key].min}
                        max={FISHEYE_LIMITS[key].max}
                        step={0.05}
                        format={times}
                        onChange={(value) => onTuningChange({ [key]: value })}
                        onDragStart={onSliderPointerDown}
                        onDragEnd={onSliderCommit}
                    />
                ))}
            </Group>

            <Group def={FISHEYE_RENDER_GROUP}>
                <LyricRenderQualityRows
                    value={resolved.render}
                    onChange={patch => onTuningChange({ render: { ...resolved.render, ...patch } })}
                    antialias={false}
                />
            </Group>
        </>
    );
};

export default FisheyeSettingsPanel;
