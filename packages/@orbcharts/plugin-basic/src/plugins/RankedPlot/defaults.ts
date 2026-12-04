import type {
  RankedPlotPluginParams,
  RankedPlotRankedBubbleParams,
  RankedPlotRankAxisParams,
  RankedPlotCategoryGuideParams,
  RankedPlotCategoryAxisParams,
  RankedPlotCategoryZoomParams,
  RankedPlotRankLineParams
} from './types'
import { DEFAULT_CATEGORY_AXIS } from '../../const/sharedPluginParams'

export const DEFAULT_RANKED_PLOT_PLUGIN_PARAMS: RankedPlotPluginParams = {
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
    transitionDuration: 100,
    transitionEase: 'easeCubic'
  },
  visibleFilter: (datum) => true,
  // RankedPlot 的類別軸不支援 reverse（型別為 CategoryAxis），只取範圍相關的預設值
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
DEFAULT_RANKED_PLOT_PLUGIN_PARAMS.visibleFilter.toString = () => '(datum) => true'

export const DEFAULT_RANKED_PLOT_RANKED_BUBBLE_PARAMS: RankedPlotRankedBubbleParams = {
  sizeAdjust: 0.8,
  arcScaleType: 'area',
  valueLinearOpacity: [0.5, 1],
  showZeroValue: false
}

export const DEFAULT_RANKED_PLOT_RANK_AXIS_PARAMS: RankedPlotRankAxisParams = {
  label: '',
  labelOffset: [0, 0],
  labelColorType: 'primary',
  seriesLabelPadding: 20,
  seriesLabelColorType: 'primary'
}

export const DEFAULT_RANKED_PLOT_CATEGORY_GUIDE_PARAMS: RankedPlotCategoryGuideParams = {
  showLine: true,
  showLabel: 'auto',
  lineDashArray: '3, 3',
  lineColorType: 'primary',
  labelColorType: 'primary',
  labelTextColorType: 'background',
  labelTextFormat: text => text,
  labelPadding: 20
}
DEFAULT_RANKED_PLOT_CATEGORY_GUIDE_PARAMS.labelTextFormat.toString = () => `text => text`

export const DEFAULT_RANKED_PLOT_CATEGORY_AXIS_PARAMS: RankedPlotCategoryAxisParams = {
  label: '',
  labelOffset: [0, 0],
  labelColorType: 'primary',
  axisLineVisible: true,
  axisLineColorType: 'primary',
  ticks: 'all',
  tickFormat: 'auto',
  tickLineVisible: true,
  tickPadding: 20,
  tickFullLine: false,
  tickFullLineDasharray: 'none',
  tickColorType: 'secondary',
  tickTextRotate: 'auto',
  tickTextColorType: 'primary',
  placement: 'top'
}

export const DEFAULT_RANKED_PLOT_CATEGORY_ZOOM_PARAMS: RankedPlotCategoryZoomParams = {}

export const DEFAULT_RANKED_PLOT_RANK_LINE_PARAMS: RankedPlotRankLineParams = {
  lineCurve: 'curveBumpX',
  lineWidth: 3,
  opacity: 0.85,
  showZeroValue: false
}