import React from 'react';
import { Group, Row, Segmented, type SettingsGroupDef } from '../../modal/settings/kit';
import type { VisualizerSettingsPanelProps } from '../definition';
import { SliderRow, ToggleRow } from '../panelRows';
import LyricRenderQualityRows from '../renderQuality/LyricRenderQualityRows';
import { normalizeAlleppeyTuning } from './tuning';
import { ALLEPPEY_LIMITS, type AlleppeyPalette, type AlleppeyTuning } from './types';

// src/components/visualizer/alleppey/AlleppeySettingsPanel.tsx
// Settings controls for Alleppey Backwaters monsoon rain ripples, floating lanterns, houseboat & WebGL quality.

const COLOR_GROUP: SettingsGroupDef = { id: 'vis-alleppey-color', titleKey: 'options.alleppeyColorSection' };
const STAGE_GROUP: SettingsGroupDef = { id: 'vis-alleppey-stage', titleKey: 'options.alleppeyStageSection' };
const SKY_GROUP: SettingsGroupDef = { id: 'vis-alleppey-sky', titleKey: 'options.alleppeySkySection' };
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
            <Group def={COLOR_GROUP}>
                <Row label={t('options.alleppeyPalette')}>
                    <Segmented<AlleppeyPalette>
                        value={resolved.palette}
                        options={[
                            { value: 'monsoon', label: t('options.alleppeyPaletteMonsoon') },
                            { value: 'lantern', label: t('options.alleppeyPaletteLantern') },
                            { value: 'emerald', label: t('options.alleppeyPaletteEmerald') },
                            { value: 'midnight', label: t('options.alleppeyPaletteMidnight') },
                            { value: 'theme', label: t('options.alleppeyPaletteTheme') },
                        ]}
                        onChange={palette => onTuningChange({ palette })}
                    />
                </Row>
                <ToggleRow
                    label={t('options.alleppeyBackwaterFrame')}
                    checked={resolved.backwaterFrame}
                    onChange={backwaterFrame => onTuningChange({ backwaterFrame })}
                />
                <ToggleRow
                    label={t('options.alleppeyShowHouseboat')}
                    checked={resolved.showHouseboat}
                    onChange={showHouseboat => onTuningChange({ showHouseboat })}
                />
            </Group>

            <Group def={STAGE_GROUP}>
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
                    label={t('options.alleppeyWaveMotion')}
                    value={resolved.waveMotion}
                    min={ALLEPPEY_LIMITS.waveMotion.min}
                    max={ALLEPPEY_LIMITS.waveMotion.max}
                    step={0.05}
                    format={formatTimes}
                    onChange={waveMotion => onTuningChange({ waveMotion })}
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

            <Group def={SKY_GROUP}>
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

export default AlleppeySettingsPanel;
