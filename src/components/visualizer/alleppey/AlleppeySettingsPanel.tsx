import React from 'react';
import { Group, Row, Segmented, type SettingsGroupDef } from '../../modal/settings/kit';
import type { VisualizerSettingsPanelProps } from '../definition';
import { SliderRow, ToggleRow } from '../panelRows';
import LyricRenderQualityRows from '../renderQuality/LyricRenderQualityRows';
import { normalizeAlleppeyTuning } from './tuning';
import {
    ALLEPPEY_LIMITS,
    type AlleppeyPalette,
    type AlleppeyQuality,
    type AlleppeyTuning,
} from './types';

// src/components/visualizer/alleppey/AlleppeySettingsPanel.tsx
// Settings controls for Alappuzha Backwaters presets, water mirror physics, lanterns, camera & quality.

const ENV_GROUP: SettingsGroupDef = { id: 'vis-alleppey-env', titleKey: 'options.alleppeyEnvSection' };
const WATER_GROUP: SettingsGroupDef = { id: 'vis-alleppey-water', titleKey: 'options.alleppeyWaterSection' };
const LIGHTING_GROUP: SettingsGroupDef = { id: 'vis-alleppey-lighting', titleKey: 'options.alleppeyLightingSection' };
const CAMERA_GROUP: SettingsGroupDef = { id: 'vis-alleppey-camera', titleKey: 'options.alleppeyCameraSection' };
const RENDER_GROUP: SettingsGroupDef = { id: 'vis-alleppey-render', titleKey: 'options.lyricRenderSection' };

const formatTimes = (v: number) => `${v.toFixed(2)}×`;
const formatPct = (v: number) => `${Math.round(v * 100)}%`;

const AlleppeySettingsPanel: React.FC<VisualizerSettingsPanelProps<AlleppeyTuning>> = ({
    t,
    tuning,
    onTuningChange,
    onSliderPointerDown,
    onSliderCommit,
}) => {
    const resolved = normalizeAlleppeyTuning(tuning);

    return (
        <>
            <Group def={ENV_GROUP}>
                <Row label={t('options.alleppeyPalette')}>
                    <Segmented<AlleppeyPalette>
                        value={resolved.palette}
                        options={[
                            { value: 'goldenHour', label: t('options.alleppeyPaletteGoldenHour') },
                            { value: 'monsoon', label: t('options.alleppeyPaletteMonsoon') },
                            { value: 'lantern', label: t('options.alleppeyPaletteLantern') },
                            { value: 'dawn', label: t('options.alleppeyPaletteDawn') },
                        ]}
                        onChange={palette => onTuningChange({ palette })}
                    />
                </Row>
                <ToggleRow
                    label={t('options.alleppeyShowHouseboat')}
                    checked={resolved.showHouseboat}
                    onChange={showHouseboat => onTuningChange({ showHouseboat })}
                />
                <ToggleRow
                    label={t('options.alleppeyBackwaterFrame')}
                    checked={resolved.backwaterFrame}
                    onChange={backwaterFrame => onTuningChange({ backwaterFrame })}
                />
            </Group>

            <Group def={WATER_GROUP}>
                <SliderRow
                    label={t('options.alleppeyReflectionIntensity')}
                    value={resolved.reflectionIntensity}
                    min={ALLEPPEY_LIMITS.reflectionIntensity.min}
                    max={ALLEPPEY_LIMITS.reflectionIntensity.max}
                    step={0.05}
                    format={formatTimes}
                    onChange={reflectionIntensity => onTuningChange({ reflectionIntensity })}
                    onDragStart={onSliderPointerDown}
                    onDragEnd={onSliderCommit}
                />
                <SliderRow
                    label={t('options.alleppeyWaterCalmness')}
                    value={resolved.waterCalmness}
                    min={ALLEPPEY_LIMITS.waterCalmness.min}
                    max={ALLEPPEY_LIMITS.waterCalmness.max}
                    step={0.05}
                    format={formatTimes}
                    onChange={waterCalmness => onTuningChange({ waterCalmness })}
                    onDragStart={onSliderPointerDown}
                    onDragEnd={onSliderCommit}
                />
                <ToggleRow
                    label={t('options.alleppeyShowLyricReflection')}
                    checked={resolved.showLyricReflection}
                    onChange={showLyricReflection => onTuningChange({ showLyricReflection })}
                />
            </Group>

            <Group def={LIGHTING_GROUP}>
                <SliderRow
                    label={t('options.alleppeyLanternGlow')}
                    value={resolved.lanternGlow}
                    min={ALLEPPEY_LIMITS.lanternGlow.min}
                    max={ALLEPPEY_LIMITS.lanternGlow.max}
                    step={0.05}
                    format={formatTimes}
                    onChange={lanternGlow => onTuningChange({ lanternGlow })}
                    onDragStart={onSliderPointerDown}
                    onDragEnd={onSliderCommit}
                />
                <SliderRow
                    label={t('options.alleppeyBloom')}
                    value={resolved.bloom}
                    min={ALLEPPEY_LIMITS.bloom.min}
                    max={ALLEPPEY_LIMITS.bloom.max}
                    step={0.05}
                    format={formatTimes}
                    onChange={bloom => onTuningChange({ bloom })}
                    onDragStart={onSliderPointerDown}
                    onDragEnd={onSliderCommit}
                />
                <SliderRow
                    label={t('options.alleppeyRainAmount')}
                    value={resolved.rainAmount}
                    min={ALLEPPEY_LIMITS.rainAmount.min}
                    max={ALLEPPEY_LIMITS.rainAmount.max}
                    step={0.05}
                    format={formatTimes}
                    onChange={rainAmount => onTuningChange({ rainAmount })}
                    onDragStart={onSliderPointerDown}
                    onDragEnd={onSliderCommit}
                />
                <SliderRow
                    label={t('options.alleppeySky')}
                    value={resolved.sky}
                    min={ALLEPPEY_LIMITS.sky.min}
                    max={ALLEPPEY_LIMITS.sky.max}
                    step={0.02}
                    format={formatPct}
                    onChange={sky => onTuningChange({ sky })}
                    onDragStart={onSliderPointerDown}
                    onDragEnd={onSliderCommit}
                />
            </Group>

            <Group def={CAMERA_GROUP}>
                <SliderRow
                    label={t('options.alleppeyCameraDrift')}
                    value={resolved.cameraDrift}
                    min={ALLEPPEY_LIMITS.cameraDrift.min}
                    max={ALLEPPEY_LIMITS.cameraDrift.max}
                    step={0.05}
                    format={formatTimes}
                    onChange={cameraDrift => onTuningChange({ cameraDrift })}
                    onDragStart={onSliderPointerDown}
                    onDragEnd={onSliderCommit}
                />
                <SliderRow
                    label={t('options.alleppeyTextMotion')}
                    value={resolved.textMotion}
                    min={ALLEPPEY_LIMITS.textMotion.min}
                    max={ALLEPPEY_LIMITS.textMotion.max}
                    step={0.05}
                    format={formatTimes}
                    onChange={textMotion => onTuningChange({ textMotion })}
                    onDragStart={onSliderPointerDown}
                    onDragEnd={onSliderCommit}
                />
            </Group>

            <Group def={RENDER_GROUP}>
                <Row label={t('options.alleppeyQuality')}>
                    <Segmented<AlleppeyQuality>
                        value={resolved.quality}
                        options={[
                            { value: 'auto', label: t('options.alleppeyQualityAuto') },
                            { value: 'low', label: t('options.alleppeyQualityLow') },
                            { value: 'medium', label: t('options.alleppeyQualityMedium') },
                            { value: 'high', label: t('options.alleppeyQualityHigh') },
                        ]}
                        onChange={quality => onTuningChange({ quality })}
                    />
                </Row>
                <LyricRenderQualityRows
                    value={resolved.render}
                    onChange={patch => onTuningChange({ render: { ...resolved.render, ...patch } })}
                    antialias
                />
            </Group>
        </>
    );
};

export default AlleppeySettingsPanel;
