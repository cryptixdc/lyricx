import React from 'react';
import { Group, Row, Segmented, type SettingsGroupDef } from '../../modal/settings/kit';
import type { VisualizerSettingsPanelProps } from '../definition';
import { SliderRow, ToggleRow } from '../panelRows';
import LyricRenderQualityRows from '../renderQuality/LyricRenderQualityRows';
import { normalizeKeralaTuning } from './tuning';
import { DEFAULT_KERALA_TUNING, KERALA_LIMITS, type KeralaPalette, type KeralaTuning } from './types';

// src/components/visualizer/kerala/KeralaSettingsPanel.tsx
// Settings controls for Kerala Munnar palette, tea hills, valley mist, waterfall, Neelakurinji blooms & WebGL quality.

const COLOR_GROUP: SettingsGroupDef = { id: 'vis-kerala-color', titleKey: 'options.keralaColorSection' };
const STAGE_GROUP: SettingsGroupDef = { id: 'vis-kerala-stage', titleKey: 'options.keralaStageSection' };
const SKY_GROUP: SettingsGroupDef = { id: 'vis-kerala-sky', titleKey: 'options.keralaSkySection' };
const RENDER_GROUP: SettingsGroupDef = { id: 'vis-kerala-render', titleKey: 'options.lyricRenderSection' };

const formatTimes = (v: number) => `${v.toFixed(2)}×`;
const formatPct = (v: number) => `${Math.round(v * 100)}%`;

const KeralaSettingsPanel: React.FC<VisualizerSettingsPanelProps<KeralaTuning>> = ({
    t,
    tuning = DEFAULT_KERALA_TUNING,
    onTuningChange,
    onSliderPointerDown,
    onSliderCommit,
}) => {
    const resolved = normalizeKeralaTuning(tuning);

    return (
        <>
            <Group def={COLOR_GROUP}>
                <Row label={t('options.keralaPalette')}>
                    <Segmented<KeralaPalette>
                        value={resolved.palette}
                        options={[
                            { value: 'mist', label: t('options.keralaPaletteMist') },
                            { value: 'neelakurinji', label: t('options.keralaPaletteNeelakurinji') },
                            { value: 'sunrise', label: t('options.keralaPaletteSunrise') },
                            { value: 'monsoon', label: t('options.keralaPaletteMonsoon') },
                            { value: 'theme', label: t('options.keralaPaletteTheme') },
                        ]}
                        onChange={palette => onTuningChange({ palette })}
                    />
                </Row>
                <ToggleRow
                    label={t('options.keralaMountainFrame')}
                    checked={resolved.mountainFrame}
                    onChange={mountainFrame => onTuningChange({ mountainFrame })}
                />
                <ToggleRow
                    label={t('options.keralaWaterfall')}
                    checked={resolved.showWaterfall}
                    onChange={showWaterfall => onTuningChange({ showWaterfall })}
                />
            </Group>

            <Group def={STAGE_GROUP}>
                <SliderRow
                    label={t('options.keralaFireflyAmount')}
                    value={resolved.fireflyAmount}
                    min={KERALA_LIMITS.fireflyAmount.min}
                    max={KERALA_LIMITS.fireflyAmount.max}
                    step={0.05}
                    format={formatTimes}
                    onChange={fireflyAmount => onTuningChange({ fireflyAmount })}
                    onDragStart={onSliderPointerDown}
                    onDragEnd={onSliderCommit}
                />
                <SliderRow
                    label={t('options.keralaMistDensity')}
                    value={resolved.mistDensity}
                    min={KERALA_LIMITS.mistDensity.min}
                    max={KERALA_LIMITS.mistDensity.max}
                    step={0.05}
                    format={formatTimes}
                    onChange={mistDensity => onTuningChange({ mistDensity })}
                    onDragStart={onSliderPointerDown}
                    onDragEnd={onSliderCommit}
                />
                <SliderRow
                    label={t('options.keralaBreezeSway')}
                    value={resolved.breezeSway}
                    min={KERALA_LIMITS.breezeSway.min}
                    max={KERALA_LIMITS.breezeSway.max}
                    step={0.05}
                    format={formatTimes}
                    onChange={breezeSway => onTuningChange({ breezeSway })}
                    onDragStart={onSliderPointerDown}
                    onDragEnd={onSliderCommit}
                />
                <SliderRow
                    label={t('options.keralaTextMotion')}
                    value={resolved.textMotion}
                    min={KERALA_LIMITS.textMotion.min}
                    max={KERALA_LIMITS.textMotion.max}
                    step={0.05}
                    format={formatTimes}
                    onChange={textMotion => onTuningChange({ textMotion })}
                    onDragStart={onSliderPointerDown}
                    onDragEnd={onSliderCommit}
                />
            </Group>

            <Group def={SKY_GROUP}>
                <SliderRow
                    label={t('options.keralaSky')}
                    value={resolved.sky}
                    min={KERALA_LIMITS.sky.min}
                    max={KERALA_LIMITS.sky.max}
                    step={0.05}
                    format={formatPct}
                    onChange={sky => onTuningChange({ sky })}
                    onDragStart={onSliderPointerDown}
                    onDragEnd={onSliderCommit}
                />
                <SliderRow
                    label={t('options.keralaBloom')}
                    value={resolved.bloom}
                    min={KERALA_LIMITS.bloom.min}
                    max={KERALA_LIMITS.bloom.max}
                    step={0.05}
                    format={formatTimes}
                    onChange={bloom => onTuningChange({ bloom })}
                    onDragStart={onSliderPointerDown}
                    onDragEnd={onSliderCommit}
                />
            </Group>

            <Group def={RENDER_GROUP}>
                <LyricRenderQualityRows
                    value={resolved.render}
                    onChange={patch => onTuningChange({ render: { ...resolved.render, ...patch } })}
                    antialias
                />
            </Group>
        </>
    );
};

export default KeralaSettingsPanel;
