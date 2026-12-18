import { DEFAULT_MOTION_DURATIONS } from '../../../../../shared/motion'
import type {
  NetworkPlotPluginParams,
  ForceDirectedParams,
  ForceDirectedBubbleParams,
  NetworkPlotChordParams,
  NetworkPlotArcDiagramParams,
  NetworkPlotGroupHullParams
} from './types'

export const DEFAULT_NETWORK_PLOT_PLUGIN_PARAMS: NetworkPlotPluginParams = {
  styles: {
    padding: {
      top: 20,
      right: 20,
      bottom: 20,
      left: 20
    },
    highlightTarget: 'adjacent',
    highlightDefault: null,
    unhighlightedOpacity: 0.3,
    ...DEFAULT_MOTION_DURATIONS,
    transitionEase: 'easeCubic'
  },
  visibleFilter: (datum) => true,
  datasetIndex: 0,
  graphicRenderer: 'canvas'
}

export const DEFAULT_NETWORK_PLOT_FORCE_DIRECTED_PARAMS: ForceDirectedParams = {
  layout: 'force',
  focusNode: null,
  point: {
    radius: 10,
    fillColorType: 'data',
    strokeColorType: 'data',
    strokeWidth: 1,
    styleFn: (node) => '',
  },
  pointLabel: {
    colorType: 'primary',
    sizeFixed: false,
    styleFn: (node) => ''
  },
  arrow: {
    colorType: 'primary',
    strokeWidth: 1.5,
    pointerWidth: 5,
    pointerHeight: 5,
    styleFn: (node) => '',
  },
  arrowLabel: {
    colorType: 'primary',
    sizeFixed: false,
    styleFn: (node) => ''
  },
  force: {
    nodeStrength: -500, // 泡泡引力
    linkDistance: 100, // 連結長度
    velocityDecay: 0.1, // 衰減數
    alphaDecay: 0.05
  },
  zoomable: true,
  transform: {
    x: 0,
    y: 0,
    scale: 1
  },
  scaleExtent: {
    min: 0,
    max: Infinity
  }
}
DEFAULT_NETWORK_PLOT_FORCE_DIRECTED_PARAMS.point.styleFn.toString = () => `(node) => ''`
DEFAULT_NETWORK_PLOT_FORCE_DIRECTED_PARAMS.pointLabel.styleFn.toString = () => `(node) => ''`
DEFAULT_NETWORK_PLOT_FORCE_DIRECTED_PARAMS.arrow.styleFn.toString = () => `(edge) => ''`
DEFAULT_NETWORK_PLOT_FORCE_DIRECTED_PARAMS.arrowLabel.styleFn.toString = () => `(edge) => ''`

export const DEFAULT_NETWORK_PLOT_FORCE_DIRECTED_BUBBLE_PARAMS: ForceDirectedBubbleParams = {
  layout: 'force',
  focusNode: null,
  bubble: {
    radiusMin: 15,
    radiusMax: 45,
    sizeScaleType: 'area',
    fillColorType: 'data',
    strokeColorType: 'data',
    strokeWidth: 1,
    styleFn: (node) => '',
  },
  bubbleLabel: {
    fillRate: 0.9,
    lineHeight: 1,
    maxLineLength: 6,
    wordBreakAll: true,
    colorType: 'dataContrast',
    styleFn: (node) => ''
  },
  arrow: {
    colorType: 'primary',
    strokeWidthMin: 1.5,
    strokeWidthMax: 4.5,
    pointerWidth: 5,
    pointerHeight: 5,
    styleFn: (node) => '',
  },
  arrowLabel: {
    colorType: 'primary',
    sizeFixed: false,
    styleFn: (node) => ''
  },
  force: {
    nodeStrength: -500, // 泡泡引力
    linkDistance: 130, // 連結長度
    velocityDecay: 0.1, // 衰減數
    alphaDecay: 0.05
  },
  zoomable: true,
  transform: {
    x: 0,
    y: 0,
    scale: 1
  },
  scaleExtent: {
    min: 0,
    max: Infinity
  }
}
DEFAULT_NETWORK_PLOT_FORCE_DIRECTED_BUBBLE_PARAMS.bubble.styleFn.toString = () => `(node) => ''`
DEFAULT_NETWORK_PLOT_FORCE_DIRECTED_BUBBLE_PARAMS.bubbleLabel.styleFn.toString = () => `(node) => ''`
DEFAULT_NETWORK_PLOT_FORCE_DIRECTED_BUBBLE_PARAMS.arrow.styleFn.toString = () => `(edge) => ''`
DEFAULT_NETWORK_PLOT_FORCE_DIRECTED_BUBBLE_PARAMS.arrowLabel.styleFn.toString = () => `(edge) => ''`

export const DEFAULT_NETWORK_PLOT_CHORD_PARAMS: NetworkPlotChordParams = {
  outerRadius: 0.78,
  innerRadius: 0.7,
  padAngle: 0.04,
  ribbonOpacity: 0.65,
  strokeColorType: 'background',
  strokeWidth: 1,
  labelVisible: true,
  labelColorType: 'primary',
  labelOffset: 10
}

export const DEFAULT_NETWORK_PLOT_ARC_DIAGRAM_PARAMS: NetworkPlotArcDiagramParams = {
  direction: 'horizontal',
  sortBy: 'series',
  nodeRadius: 6,
  nodeStrokeColorType: 'background',
  nodeStrokeWidth: 1.5,
  arcColorType: 'data',
  arcWidthMin: 1,
  arcWidthMax: 4,
  arcOpacity: 0.45,
  labelVisible: true,
  labelColorType: 'primary',
  labelOffset: 10
}

export const DEFAULT_NETWORK_PLOT_GROUP_HULL_PARAMS: NetworkPlotGroupHullParams = {
  padding: 16,
  fillOpacity: 0.14,
  strokeWidth: 1.5,
  strokeDashArray: '4, 3',
  clusterStrength: 0.32,
  labelVisible: true,
  labelColorType: 'data'
}
