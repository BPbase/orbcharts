import { DEFAULT_VISIBLE_SERIES } from '../../../../../shared/visibleSeries'
import { DEFAULT_SEPARATE_BY } from '../../utils/panel/grouping'
import { CARTESIAN_AXIS_STYLE, NUMERIC_AXIS_STYLE } from '../../const/axisDefaults'
import { defaultPositionedAxisTitle } from '../../utils/axisTitle'
import { DEFAULT_MOTION_DURATIONS } from '../../../../../shared/motion'
import type { GridPlotCategoryBubbleParams } from './types'
import type { GridPlotDivergingBarParams, GridPlotWaterfallBarParams, GridPlotLollipopParams, GridPlotMarimekkoParams, GridPlotStackedAreaParams, GridPlotReferenceLineParams, GridPlotReferenceAreaParams, GridPlotValueLabelParams, GridPlotEndLabelParams, GridPlotBarParams, GridPlotTriangleBarParams, GridPlotPointParams, GridPlotPluginParams, GridPlotCategoryGuideParams, GridPlotCategoryAxisParams, GridPlotCategoryZoomParams, GridPlotAreaParams, GridPlotLineParams, GridPlotStackedBarParams, GridPlotStackedValueAxisParams, GridPlotValueAxisParams } from './types'
import { DEFAULT_CATEGORY_AXIS_STYLE, DEFAULT_CATEGORY_AXIS, DEFAULT_CONTAINER, DEFAULT_VALUE_AXIS } from '../../const/sharedPluginParams'

export const DEFAULT_SERIES_PLOT_PARAMS: GridPlotPluginParams = {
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
  visibleFilter: (datum) => true,
  container: { ...DEFAULT_CONTAINER },
  direction: 'bottom-up',
  valueScale: { ...DEFAULT_VALUE_AXIS },
  categoryScale: { ...DEFAULT_CATEGORY_AXIS, scaleType: 'band' },
  separateBy: DEFAULT_SEPARATE_BY,
  datasetIndex: 0,
  categoryLink: 'auto',
  graphicRenderer: 'canvas',
  stackNormalize: false,
  stackOffset: 'none',
  stackGroups: 'all',
  mirrorSeries: [],
  stackCenterSeries: null
}
DEFAULT_SERIES_PLOT_PARAMS.visibleFilter.toString = () => '(datum) => true'

export const DEFAULT_LINES_PARAMS: GridPlotLineParams = {
  lineCurve: 'curveLinear',
  lineWidth: 2,
  lineDashArray: 'none',
  accumulate: 'none'
}

export const DEFAULT_AREAS_PARAMS: GridPlotAreaParams = {
  lineCurve: 'curveLinear',
  linearGradientOpacity: [0.45, 0.05]
}

export const DEFAULT_DOTS_PARAMS: GridPlotPointParams = {
  radius: 4,
  fillColorType: 'background',
  strokeColorType: 'data',
  strokeWidth: 2,
  // strokeWidthWhileHighlight: 3,
  onlyShowHighlighted: false
}

export const DEFAULT_CATEGORY_AUX_PARAMS: GridPlotCategoryGuideParams = {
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

export const DEFAULT_BARS_DIVERGING_PARAMS: GridPlotDivergingBarParams = {
  barWidth: 'auto',
  barPadding: 1,
  barGroupPadding: 'auto',
  barRadius: false,
}

export const DEFAULT_BARS_PARAMS: GridPlotBarParams = {
  ...DEFAULT_BARS_DIVERGING_PARAMS,
  groupLayout: 'compact'
}

export const DEFAULT_STACKED_BARS_PARAMS: GridPlotStackedBarParams = {
  barWidth: 'auto',
  barGroupPadding: 'auto',
  barRadius: false,
  barPadding: 1,
}

export const DEFAULT_BARS_TRIANGLE_PARAMS: GridPlotTriangleBarParams = {
  barWidth: 'auto',
  barPadding: 1,
  barGroupPadding: 'auto',
  linearGradientOpacity: [1, 0]
}

export const DEFAULT_CATEGORY_AXIS_PARAMS: GridPlotCategoryAxisParams = { ...DEFAULT_CATEGORY_AXIS_STYLE, ...defaultPositionedAxisTitle, ...CARTESIAN_AXIS_STYLE }

export const DEFAULT_VALUE_AXIS_PARAMS: GridPlotValueAxisParams = {
  ...defaultPositionedAxisTitle,
  ...NUMERIC_AXIS_STYLE,
  ticks: 'auto',
  tickFormat: 'auto',
  tickLineVisible: true,
  tickFullLine: true,
  tickLineDashArray: 'none',
  tickTextRotate: 0,
  opposite: 'auto'
}

export const DEFAULT_STACKED_VALUE_AXIS_PARAMS: GridPlotStackedValueAxisParams = {
  ...DEFAULT_VALUE_AXIS_PARAMS
}

export const DEFAULT_CATEGORY_ZOOM_PARAMS: GridPlotCategoryZoomParams = {

}

export const DEFAULT_STACKED_AREAS_PARAMS: GridPlotStackedAreaParams = {
  lineCurve: 'curveLinear',
  linearGradientOpacity: [1, 1]
}
export const DEFAULT_GRID_REFERENCE_LINE_PARAMS: GridPlotReferenceLineParams = {
  axis: 'value', value: 'mean', category: 0, label: '', lineColorType: 'primary', lineWidth: 1, lineDashArray: '3, 3'
}
export const DEFAULT_GRID_REFERENCE_AREA_PARAMS: GridPlotReferenceAreaParams = {
  from: 0, to: 'mean', fillColorType: 'primary', fillOpacity: 0.12
}
export const DEFAULT_GRID_VALUE_LABEL_PARAMS: GridPlotValueLabelParams = { padding: 8, colorType: 'primary', valueFormat: 'auto' }
export const DEFAULT_GRID_END_LABEL_PARAMS: GridPlotEndLabelParams = { padding: 8, colorType: 'data' }

export const DEFAULT_WATERFALL_BAR_PARAMS: GridPlotWaterfallBarParams = { subtotalCategories: [] }
export const DEFAULT_LOLLIPOP_PARAMS: GridPlotLollipopParams = { radius: 4, lineWidth: 2 }
export const DEFAULT_MARIMEKKO_PARAMS: GridPlotMarimekkoParams = { cellGap: 2 }

export const DEFAULT_GRID_PLOT_CATEGORY_BUBBLE_PARAMS: GridPlotCategoryBubbleParams = {
  sizeFactor: 0.8,
  sizeScaleType: 'area',
  opacityRange: [0.5, 1],
  showZeroValue: false
}
