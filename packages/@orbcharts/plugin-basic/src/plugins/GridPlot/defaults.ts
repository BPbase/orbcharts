import type { GridPlotBarParams, GridPlotTriangleBarParams, GridPlotPointParams, GridPlotPluginParams, GridPlotCategoryGuideParams, GridPlotCategoryAxisParams, GridPlotCategoryZoomParams, GridPlotLineAreaParams, GridPlotLineParams, GridPlotStackedBarParams, GridPlotStackedValueAxisParams, GridPlotValueAxisParams } from './types'
import { DEFAULT_CATEGORY_AXIS, DEFAULT_CONTAINER, DEFAULT_VALUE_AXIS } from '../../const/sharedPluginParams'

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
    transitionDuration: 800,
    transitionEase: 'easeCubic'
  },
  visibleFilter: (datum) => true,
  container: { ...DEFAULT_CONTAINER },
  direction: 'bottom-up',
  valueScale: { ...DEFAULT_VALUE_AXIS },
  categoryScale: { ...DEFAULT_CATEGORY_AXIS},
  separateSeries: false,
  datasetIndex: 0,
  graphicRenderer: 'canvas'
}
DEFAULT_SERIES_PLOT_PARAMS.visibleFilter.toString = () => '(datum) => true'

export const DEFAULT_LINES_PARAMS: GridPlotLineParams = {
  lineCurve: 'curveLinear',
  lineWidth: 2
}

export const DEFAULT_LINE_AREAS_PARAMS: GridPlotLineAreaParams = {
  lineCurve: 'curveLinear',
  linearGradientOpacity: [1, 0]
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
  showLine: true,
  showLabel: true,
  lineDashArray: '3, 3',
  lineColorType: 'primary',
  labelColorType: 'primary',
  labelTextColorType: 'background',
  labelTextFormat: text => text,
  labelPadding: 20,
  labelRotate: 'auto'
}
DEFAULT_CATEGORY_AUX_PARAMS.labelTextFormat.toString = () => `text => text`

export const DEFAULT_BARS_PARAMS: GridPlotBarParams = {
  // barType: 'rect',
  barWidth: 'auto',
  barPadding: 1,
  barGroupPadding: 40,
  barRadius: false,
}

export const DEFAULT_BARS_DIVERGING_PARAMS: GridPlotBarParams = {
  ...DEFAULT_BARS_PARAMS
}

export const DEFAULT_STACKED_BARS_PARAMS: GridPlotStackedBarParams = {
  barWidth: 'auto',
  barGroupPadding: 10,
  barRadius: false,
}

export const DEFAULT_BARS_TRIANGLE_PARAMS: GridPlotTriangleBarParams = {
  barWidth: 'auto',
  barPadding: 1,
  barGroupPadding: 20,
  linearGradientOpacity: [1, 0]
}

export const DEFAULT_CATEGORY_AXIS_PARAMS: GridPlotCategoryAxisParams = {
  label: '',
  // labelAnchor: 'start',
  labelOffset: [0, 0],
  labelColorType: 'primary',
  axisLineVisible: true,
  axisLineColorType: 'primary',
  ticks: 'all',
  tickFormat: text => text,
  tickLineVisible: true,
  tickPadding: 20,
  tickFullLine: false,
  tickFullLineDasharray: 'none',
  tickColorType: 'secondary',
  tickTextRotate: 'auto',
  tickTextColorType: 'primary',
}
DEFAULT_CATEGORY_AXIS_PARAMS.tickFormat.toString = () => `text => text`

export const DEFAULT_VALUE_AXIS_PARAMS: GridPlotValueAxisParams = {
  label: '',
  // labelAnchor: 'end',
  labelOffset: [0, 0],
  labelColorType: 'primary',
  axisLineVisible: false,
  axisLineColorType: 'primary',
  ticks: 'auto',
  // tickFormat: ',.0f',
  // tickFormat: v => v,
  tickFormat: num => {
    if (num === null || Number.isNaN(num) == true) {
      return num || 0
    }
    const parts = num.toString().split('.')
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',')
    return parts.join('.')
  },
  tickLineVisible: true,
  tickPadding: 20,
  tickFullLine: true,
  tickFullLineDasharray: 'none',
  tickColorType: 'secondary',
  tickTextRotate: 0,
  tickTextColorType: 'primary',
  opposite: 'auto'
}
DEFAULT_VALUE_AXIS_PARAMS.tickFormat.toString = () => `num => {
  if (num === null || Number.isNaN(num) == true) {
    return num || 0
  }
  const parts = num.toString().split('.')
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return parts.join('.')
}`

export const DEFAULT_STACKED_VALUE_AXIS_PARAMS: GridPlotStackedValueAxisParams = {
  ...DEFAULT_VALUE_AXIS_PARAMS
}

export const DEFAULT_CATEGORY_ZOOM_PARAMS: GridPlotCategoryZoomParams = {

}
