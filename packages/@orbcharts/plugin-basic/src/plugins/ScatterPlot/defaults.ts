import { DEFAULT_MOTION_DURATIONS } from '../../../../../shared/motion'
import type { ScatterPlotFramePlayerParams, ScatterPlotDensityContourParams, ScatterPlotConnectedLineParams, ScatterPlotQuadrantGuideParams, ScatterPlotPointLabelParams, ScatterPlotTrendLineParams, ScatterPlotPluginParams, ScatterPlotXZoomParams, ScatterPlotXYAxesParams, ScatterPlotXYGuideParams, ScatterPlotBubbleParams, ScatterPlotPointParams } from './types'
import { DEFAULT_X_Y_AXIS, DEFAULT_CONTAINER } from '../../const/sharedPluginParams'

export const DEFAULT_SCATTER_PLOT_PARAMS: ScatterPlotPluginParams = {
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
  container: { ...DEFAULT_CONTAINER },
  xScale: { ...DEFAULT_X_Y_AXIS },
  yScale: { ...DEFAULT_X_Y_AXIS },
  separateSeries: false,
  datasetIndex: 0,
  graphicRenderer: 'canvas',
  autoplay: true,
  loop: false,
  frameDimension: 'none'
}
DEFAULT_SCATTER_PLOT_PARAMS.visibleFilter.toString = () => '(datum) => true'


export const DEFAULT_SCATTER_PLOT_POINT_PARAMS: ScatterPlotPointParams = {
  radius: 5,
  fillColorType: 'data',
  strokeColorType: 'data',
  strokeWidth: 0,
}

export const DEFAULT_SCATTER_PLOT_BUBBLE_PARAMS: ScatterPlotBubbleParams = {
  // radius: 5,
  fillColorType: 'data',
  strokeColorType: 'data',
  strokeWidth: 0,
  opacityRange: [0.8, 0.8],
  sizeScaleType: 'area',
  sizeFactor: 0.5
}

export const DEFAULT_SCATTER_PLOT_X_Y_GUIDE_PARAMS: ScatterPlotXYGuideParams = {
  xAxis: {
    lineVisible: true,
    labelVisible: true,
    lineDashArray: '3, 3',
    lineColorType: 'primary',
    labelColorType: 'primary',
    labelTextColorType: 'background',
    labelTextFormat: 'auto',
    labelPadding: 20,
    // labelRotate: 0
  },
  yAxis: {
    lineVisible: true,
    labelVisible: true,
    lineDashArray: '3, 3',
    lineColorType: 'primary',
    labelColorType: 'primary',
    labelTextColorType: 'background',
    labelTextFormat: 'auto',
    labelPadding: 20,
    // labelRotate: 0
  }
}


export const DEFAULT_SCATTER_PLOT_X_Y_AXES_PARAMS: ScatterPlotXYAxesParams = {
  xAxis: {
    title: '',
    titleOffset: [0, 0],
    titleColorType: 'primary',
    axisLineVisible: false,
    axisLineColorType: 'primary',
    ticks: 'auto',
    tickFormat: 'auto',
    tickLineVisible: true,
    tickPadding: 20,
    tickFullLine: true,
    tickLineDashArray: 'none',
    tickColorType: 'secondary',
    tickTextColorType: 'primary'
  },
  yAxis: {
    title: '',
    titleOffset: [0, 0],
    titleColorType: 'primary',
    axisLineVisible: false,
    axisLineColorType: 'primary',
    ticks: 'auto',
    tickFormat: 'auto',
    tickLineVisible: true,
    tickPadding: 20,
    tickFullLine: true,
    tickLineDashArray: 'none',
    tickColorType: 'secondary',
    tickTextColorType: 'primary'
  }
}

export const DEFAULT_SCATTER_PLOT_X_ZOOM_PARAMS: ScatterPlotXZoomParams = {

}

export const DEFAULT_QUADRANT_GUIDE_PARAMS: ScatterPlotQuadrantGuideParams = {
  xValue: 'auto',
  yValue: 'auto',
  titles: ['II', 'I', 'III', 'IV']
}

export const DEFAULT_POINT_LABEL_PARAMS: ScatterPlotPointLabelParams = {
  labelFn: d => d.name,
  labelColorType: 'primary'
}
DEFAULT_POINT_LABEL_PARAMS.labelFn.toString = () => 'd => d.name'

export const DEFAULT_TREND_LINE_PARAMS: ScatterPlotTrendLineParams = {
  lineColorType: 'primary',
  strokeWidth: 2
}

export const DEFAULT_FRAME_PLAYER_PARAMS: ScatterPlotFramePlayerParams = { frameInterval: 1000 }
export const DEFAULT_DENSITY_CONTOUR_PARAMS: ScatterPlotDensityContourParams = {
  bandwidth: 'auto', fillColorType: 'data'
}
export const DEFAULT_CONNECTED_LINE_PARAMS: ScatterPlotConnectedLineParams = {
  orderDimension: 'auto', lineColorType: 'data', strokeWidth: 2
}
