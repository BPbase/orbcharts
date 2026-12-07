import { DEFAULT_MOTION_DURATIONS } from '../../../../../shared/motion'
import { DEFAULT_DOTS_PARAMS } from '../GridPlot/defaults'
import type {
  RankPlotPluginParams,
  RankPlotRankPointParams,
  RankPlotRankBubbleParams,
  RankPlotRankAxisParams,
  RankPlotCategoryGuideParams,
  RankPlotCategoryAxisParams,
  RankPlotCategoryZoomParams,
  RankPlotRankLineParams
} from './types'
import { DEFAULT_CATEGORY_AXIS } from '../../const/sharedPluginParams'

export const DEFAULT_RANK_PLOT_RANK_POINT_PARAMS: RankPlotRankPointParams = {
  ...DEFAULT_DOTS_PARAMS,
  radius: 8,
  fillColorType: 'data',
  showZeroValue: false
}

export const DEFAULT_RANK_PLOT_PLUGIN_PARAMS: RankPlotPluginParams = {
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
  // RankPlot 的類別軸不支援 reverse（型別為 CategoryAxis），只取範圍相關的預設值
  categoryScale: {
    scaleDomain: DEFAULT_CATEGORY_AXIS.scaleDomain,
    scalePadding: DEFAULT_CATEGORY_AXIS.scalePadding,
  },
  rankedScale: {
    limit: 10,
    rankBy: 'auto'
  },
  datasetIndex: 0,
  categoryLink: 'auto',
  graphicRenderer: 'canvas'
}
DEFAULT_RANK_PLOT_PLUGIN_PARAMS.visibleFilter.toString = () => '(datum) => true'

export const DEFAULT_RANK_PLOT_RANK_BUBBLE_PARAMS: RankPlotRankBubbleParams = {
  sizeFactor: 0.8,
  sizeScaleType: 'area',
  opacityRange: [0.5, 1],
  showZeroValue: false
}

export const DEFAULT_RANK_PLOT_RANK_AXIS_PARAMS: RankPlotRankAxisParams = {
  title: '',
  titleOffset: [0, 0],
  titleColorType: 'primary',
  seriesLabelPadding: 20,
  seriesLabelColorType: 'primary'
}

export const DEFAULT_RANK_PLOT_CATEGORY_GUIDE_PARAMS: RankPlotCategoryGuideParams = {
  lineVisible: true,
  labelVisible: 'auto',
  lineDashArray: '3, 3',
  lineColorType: 'primary',
  labelColorType: 'primary',
  labelTextColorType: 'background',
  labelTextFormat: text => text,
  labelPadding: 20
}
DEFAULT_RANK_PLOT_CATEGORY_GUIDE_PARAMS.labelTextFormat.toString = () => `text => text`

export const DEFAULT_RANK_PLOT_CATEGORY_AXIS_PARAMS: RankPlotCategoryAxisParams = {
  title: '',
  titleOffset: [0, 0],
  titleColorType: 'primary',
  axisLineVisible: true,
  axisLineColorType: 'primary',
  ticks: 'all',
  tickFormat: 'auto',
  tickLineVisible: true,
  tickPadding: 20,
  tickFullLine: false,
  tickLineDashArray: 'none',
  tickColorType: 'secondary',
  tickTextRotate: 'auto',
  tickTextColorType: 'primary',
  placement: 'top'
}

export const DEFAULT_RANK_PLOT_CATEGORY_ZOOM_PARAMS: RankPlotCategoryZoomParams = {}

export const DEFAULT_RANK_PLOT_RANK_LINE_PARAMS: RankPlotRankLineParams = {
  lineCurve: 'curveBumpX',
  lineWidth: 3,
  opacity: 0.85,
  showZeroValue: false
}