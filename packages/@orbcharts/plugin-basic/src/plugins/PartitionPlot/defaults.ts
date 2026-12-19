import { DEFAULT_VISIBLE_SERIES } from '../../../../../shared/visibleSeries'
import { DEFAULT_SEPARATE_BY } from '../../utils/panel/grouping'
import { DEFAULT_MOTION_DURATIONS } from '../../../../../shared/motion'
import type { PartitionPlotLiquidFillParams, PartitionPlotWaffleParams, PartitionPlotFunnelParams, PartitionPlotProgressRingParams, PartitionPlotBubbleParams, PartitionPlotCenterTextParams, PartitionPlotPieLabelParams, PartitionPlotRoseLabelParams, PartitionPlotRoseParams, PartitionPlotPluginParams, PartitionPlotPieParams, PartitionPlotGaugeNeedleParams, } from './types'
import type { EventData, ModelDatumSeries } from '@orbcharts/core'
import { DEFAULT_CONTAINER } from '../../const/sharedPluginParams'

export const DEFAULT_PARTITION_PLOT_PLUGIN_PARAMS: PartitionPlotPluginParams = {
  centerOffset: 'auto',
  graphicRenderer: 'canvas',
  styles: {
    padding: {
      top: 20,
      right: 20,
      bottom: 20,
      left: 20
    },
    highlightTarget: 'datum',
    highlightDefault: null,
    unhighlightedOpacity: 0.3,
    ...DEFAULT_MOTION_DURATIONS,
    transitionEase: 'easeCubic'
  },
  visibleSeries: DEFAULT_VISIBLE_SERIES,
  visibleFilter: (datum: ModelDatumSeries) => true,
  sort: null,
  // seriesLabels: [],
  container: {
    ...DEFAULT_CONTAINER
  },
  separateBy: DEFAULT_SEPARATE_BY,
  // sumSeries: false,
  datasetIndex: 0
}
DEFAULT_PARTITION_PLOT_PLUGIN_PARAMS.visibleFilter.toString = () => '(datum) => true'

export const DEFAULT_PARTITION_PLOT_BUBBLE_PARAMS: PartitionPlotBubbleParams = {
  force: {
    strength: 0.08, // 泡泡引力
    velocityDecay: 0.3, // 衰減數
    collisionSpacing: 2 // 泡泡間距
  },
  bubbleLabel: {
    labelFn: d => String(d.name),
    colorType: 'dataContrast',
    fillRate: 0.6,
    lineHeight: 1,
    maxLineLength: 6,
    wordBreakAll: true,
  },
  // highlightRIncrease: 0,
  sizeScaleType: 'area',
  groupBy: 'none',
  groupLayout: 'natural',
  gridRows: 'auto',
  gridColumns: 'auto',
  sortOrder: 'desc',
  labelOnly: false
}
DEFAULT_PARTITION_PLOT_BUBBLE_PARAMS.bubbleLabel.labelFn.toString = () => `d => String(d.name)`

export const DEFAULT_PIE_PARAMS: PartitionPlotPieParams = {
  outerRadius: 0.85,
  innerRadius: 0,
  outerRadiusWhileHighlight: 0.9,
  startAngle: 0,
  endAngle: Math.PI * 2,
  padAngle: 0,
  strokeColorType: 'background',
  strokeWidth: 1,
  // padRadius: 100,
  cornerRadius: 0,
}


export const DEFAULT_PARTITION_PLOT_CENTER_TEXT_PARAMS: PartitionPlotCenterTextParams = {
  renderFn: (eventData: EventData) => {
    // 沒有 hover 的資料時（例如進場動畫期間 target 為 null）不顯示
    if ((eventData.eventName === 'mouseover' || eventData.eventName === 'mousemove') && eventData.target) {
      return [String(eventData.target.value)]
    }
    return [
      // String(
      //   Math.round(
      //     eventData.data.reduce((acc, seriesData) => {
      //       return acc + seriesData.reduce((_acc, data) => {
      //         return _acc + (data.value ?? 0)
      //       }, 0)
      //     }, 0) * (eventData.tween ?? 1)
      //   )
      // )
    ]
  },
  textAttrs: [
    {
      "transform": "translate(0, 0)"
    }
  ],
  textStyles: [
    {
      "font-weight": "bold",
      "text-anchor": "middle",
      "pointer-events": "none",
      "dominant-baseline": "middle",
      "font-size": 64,
      "fill": "#000"
    }
  ]
}
DEFAULT_PARTITION_PLOT_CENTER_TEXT_PARAMS.renderFn.toString = () => `(eventData) => {
  if ((eventData.eventName === 'mouseover' || eventData.eventName === 'mousemove') && eventData.target) {
    return [String(eventData.target.value)]
  }
  return []
}`

export const DEFAULT_PARTITION_PLOT_PIE_LABEL_PARAMS: PartitionPlotPieLabelParams = {
  // solidColor: undefined,
  // colors: DEFAULT_COLORS,
  outerRadius: 0.85,
  outerRadiusWhileHighlight: 0.9,
  // innerRadius: 0,
  // enterDuration: 800,
  startAngle: 0,
  endAngle: Math.PI * 2,
  labelCentroidFactor: 2.1,
  // fontSize: 12,
  labelColorType: 'primary',
  labelFn: d => String(d.name),
}
DEFAULT_PARTITION_PLOT_PIE_LABEL_PARAMS.labelFn.toString = () => `d => String(d.name)`

export const DEFAULT_ROSE_PARAMS: PartitionPlotRoseParams = {
  outerRadius: 0.95,
  padAngle: 0,
  strokeColorType: 'background',
  strokeWidth: 0.5,
  cornerRadius: 0,
  sizeScaleType: 'area',
  angleIncreaseWhileHighlight: 0.05
}

export const DEFAULT_PARTITION_PLOT_ROSE_LABEL_PARAMS: PartitionPlotRoseLabelParams = {
  outerRadius: 0.95,
  labelCentroidFactor: 2.1,
  labelFn: d => String(d.name),
  labelColorType: 'primary',
  sizeScaleType: 'area'
}
DEFAULT_PARTITION_PLOT_ROSE_LABEL_PARAMS.labelFn.toString = () => `d => String(d.name)`

export const DEFAULT_PARTITION_PLOT_GAUGE_NEEDLE_PARAMS: PartitionPlotGaugeNeedleParams = {
  // startAngle: 0,
  // endAngle: Math.PI * 2,
  startAngle: - Math.PI / 2,
  endAngle: Math.PI / 2,
  radius: 0.6,
  indicatorType: 'needle',
  size: 10,
  colorType: 'data',
  // autoHighlight: false,
  value: 0,
}
export const DEFAULT_WAFFLE_PARAMS: PartitionPlotWaffleParams = { gridColumns: 10, gridRows: 10, valueMode: 'percentage', fillDirection: 'horizontal', iconPath: 'auto' }

export const DEFAULT_FUNNEL_PARAMS: PartitionPlotFunnelParams = { labelVisible: true }

export const DEFAULT_PROGRESS_RING_PARAMS: PartitionPlotProgressRingParams = { targetValue: 100 }

export const DEFAULT_LIQUID_FILL_PARAMS: PartitionPlotLiquidFillParams = {
  targetValue: 100,
  waveAmplitude: 0.06,
  waveCount: 2,
  waveDuration: 2000,
  labelVisible: true
}
