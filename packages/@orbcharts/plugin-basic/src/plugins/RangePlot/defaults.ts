import { DEFAULT_CONTAINER } from '../../const/sharedPluginParams'
import { DEFAULT_SEPARATE_BY } from '../../utils/panel/grouping'
import { defaultPositionedAxisTitle } from '../../utils/axisTitle'
import { CARTESIAN_AXIS_STYLE, NUMERIC_AXIS_STYLE } from '../../const/axisDefaults'
import { DEFAULT_MOTION_DURATIONS } from '../../../../../shared/motion'
import type {
  RangePlotPluginParams,
  RangePlotRangeBarParams,
  RangePlotCategoryAxisParams,
  RangePlotValueAxisParams,
  RangePlotCategoryZoomParams,
  RangePlotCategoryGuideParams,
  RangePlotCandlestickParams,
  RangePlotRangeAreaParams
} from './types'

export const DEFAULT_RANGE_PLOT_PLUGIN_PARAMS: RangePlotPluginParams = {
  separateBy: DEFAULT_SEPARATE_BY,
  container: DEFAULT_CONTAINER,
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
  visibleFilter: (datum) => true,
  valueAxisPosition: 'left',
  categoryScale: {
    scaleDomain: [0, 'max'],
    scalePadding: 0.5,
  },
  // 範圍類圖表（氣溫、K 線）不從 0 開始：依資料的最小值～最大值，上下各保留 5%
  valueScale: {
    scaleDomain: ['min', 'max'],
    scaleRange: [0.05, 0.95]
  },
  datasetIndex: 0,
  categoryLink: 'auto',
  graphicRenderer: 'canvas'
}
DEFAULT_RANGE_PLOT_PLUGIN_PARAMS.visibleFilter.toString = () => '(datum) => true'

export const DEFAULT_RANGE_PLOT_RANGE_BAR_PARAMS: RangePlotRangeBarParams = {
  rangeDimensions: 'auto',
  barWidth: 'auto',
  barPadding: 1,
  barGroupPadding: 'auto',
  barRadius: false
}

export const DEFAULT_RANGE_PLOT_CATEGORY_AXIS_PARAMS: RangePlotCategoryAxisParams = {
  ...CARTESIAN_AXIS_STYLE,
  ...defaultPositionedAxisTitle,
  ticks: 'all',
  tickFormat: 'auto',
  tickLineVisible: true,
  tickFullLine: false,
  tickLineDashArray: 'none',
  tickTextRotate: 'auto',
}

export const DEFAULT_RANGE_PLOT_VALUE_AXIS_PARAMS: RangePlotValueAxisParams = {
  ...NUMERIC_AXIS_STYLE,
  ...defaultPositionedAxisTitle,
  ticks: 'auto',
  tickFormat: 'auto',
  tickLineVisible: true,
  tickFullLine: true,
  tickLineDashArray: 'none',
  tickTextRotate: 0,
}

export const DEFAULT_RANGE_PLOT_CATEGORY_ZOOM_PARAMS: RangePlotCategoryZoomParams = {}

export const DEFAULT_RANGE_PLOT_CATEGORY_AUX_PARAMS: RangePlotCategoryGuideParams = {
  lineVisible: true,
  labelVisible: 'auto',
  lineDashArray: '3, 3',
  lineColorType: 'primary',
  labelColorType: 'primary',
  labelTextColorType: 'background',
  labelTextFormat: 'auto',
  labelPadding: 20,
  labelRotate: 'auto'
}

export const DEFAULT_RANGE_PLOT_CANDLESTICK_PARAMS: RangePlotCandlestickParams = { ohlcDimensions: 'auto' }
export const DEFAULT_RANGE_PLOT_RANGE_AREA_PARAMS: RangePlotRangeAreaParams = { rangeDimensions: 'auto', fillOpacity: 0.35 }
