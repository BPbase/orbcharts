import { DEFAULT_VISIBLE_SERIES } from '../../../../../shared/visibleSeries'
import { DEFAULT_MOTION_DURATIONS } from '../../../../../shared/motion'
import { defaultPositionedAxisTitle } from '../../utils/axisTitle'
import { CARTESIAN_AXIS_STYLE, NUMERIC_AXIS_STYLE } from '../../const/axisDefaults'
import type {
  RacingPlotPluginParams, RacingPlotRacingLineParams, RacingPlotRacingAxesParams,
  RacingPlotRacingBarParams,
  RacingPlotValueLabelParams,
  RacingPlotSeriesLabelParams,
  RacingPlotFrameLabelParams,
  RacingPlotValueAxisParams,
  RacingPlotRacingBubbleParams
} from './types'

export const DEFAULT_RACING_PLOT_PLUGIN_PARAMS: RacingPlotPluginParams = {
  styles: {
    padding: {
      top: 20,
      right: 60,
      bottom: 20,
      left: 20
    },
    highlightTarget: 'datum',
    highlightDefault: null,
    unhighlightedOpacity: 0.3,
    ...DEFAULT_MOTION_DURATIONS,
    transitionEase: 'easeLinear'
  },
  visibleSeries: DEFAULT_VISIBLE_SERIES,
  visibleFilter: (datum) => true,
  datasetIndex: 0,
  // valueAxis: {
  //   position: 'top'
  // },
  rankedScale: {
    limit: 10
  },
  autoplay: true,
  loop: false,
  frameInterval: 1000,
  graphicRenderer: 'canvas'
}
DEFAULT_RACING_PLOT_PLUGIN_PARAMS.visibleFilter.toString = () => '(datum) => true'

export const DEFAULT_RACING_PLOT_RACING_BAR_PARAMS: RacingPlotRacingBarParams = {
  barWidth: 'auto',
  barPadding: 4,
  barRadius: 4
}

export const DEFAULT_RACING_PLOT_VALUE_LABEL_PARAMS: RacingPlotValueLabelParams = {
  padding: 8,
  colorType: 'primary',
  valueFormat: 'auto'
}

export const DEFAULT_RACING_PLOT_SERIES_LABEL_PARAMS: RacingPlotSeriesLabelParams = {
  ...defaultPositionedAxisTitle,
  seriesLabelPosition: 'inside-right',
  seriesLabelPadding: 20,
  seriesLabelColorType: 'dataContrast'
}

export const DEFAULT_RACING_PLOT_FRAME_LABEL_PARAMS: RacingPlotFrameLabelParams = {
  renderFn: (categoryLabel, frameIndex, data) => categoryLabel,
  textAttrs: [{}],
  textStyles: [{ 'font-size': '3em', 'font-weight': 'bold' }],
  paddingRight: 0,
  paddingBottom: 0
}
;(DEFAULT_RACING_PLOT_FRAME_LABEL_PARAMS.renderFn as Function).toString = () =>
  '(categoryLabel, frameIndex, data) => categoryLabel'

export const DEFAULT_RACING_PLOT_VALUE_AXIS_PARAMS: RacingPlotValueAxisParams = {
  ...defaultPositionedAxisTitle,
  ...NUMERIC_AXIS_STYLE,
  ticks: 'auto',
  tickFormat: 'auto',
  tickLineVisible: true,
  tickFullLine: true,
  tickLineDashArray: 'none',
  placement: 'top'
}

export const DEFAULT_RACING_PLOT_RACING_BUBBLE_PARAMS: RacingPlotRacingBubbleParams = {
  force: {
    strength: 0.08,
    velocityDecay: 0.3,
    collisionSpacing: 2
  },
  bubbleLabel: {
    labelFn: d => d.series,
    colorType: 'dataContrast',
    fillRate: 0.8
  }
}
DEFAULT_RACING_PLOT_RACING_BUBBLE_PARAMS.bubbleLabel.labelFn.toString = () => 'd => d.series'

export const DEFAULT_RACING_PLOT_RACING_AXES_PARAMS: RacingPlotRacingAxesParams = {
  xAxis: { ...defaultPositionedAxisTitle, ...CARTESIAN_AXIS_STYLE },
  yAxis: { ...defaultPositionedAxisTitle, ...NUMERIC_AXIS_STYLE },
  tickPadding: CARTESIAN_AXIS_STYLE.tickPadding
}

export const DEFAULT_RACING_PLOT_RACING_LINE_PARAMS: RacingPlotRacingLineParams = {
  strokeWidth: 2, labelVisible: true,
  pointVisible: true, pointRadius: 4, pointFillColorType: 'background',
  pointStrokeColorType: 'data', pointStrokeWidth: 2, pointOnlyShowHighlighted: false
}
