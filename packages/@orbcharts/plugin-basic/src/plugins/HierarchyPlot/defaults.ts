import { DEFAULT_MOTION_DURATIONS } from '../../../../../shared/motion'
import type {
  HierarchyPlotPluginParams,
  HierarchyPlotTreemapParams,
  HierarchyPlotSunburstParams,
  HierarchyPlotIcicleParams,
  HierarchyPlotTreeParams,
  HierarchyPlotCirclePackParams,
  HierarchyPlotForceTreeParams
} from './types'

export const DEFAULT_HIERARCHY_PLOT_PLUGIN_PARAMS: HierarchyPlotPluginParams = {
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
  datasetIndex: 0,
  graphicRenderer: 'canvas'
}

export const DEFAULT_HIERARCHY_PLOT_TREEMAP_PARAMS: HierarchyPlotTreemapParams = {
  paddingInner: 2,
  paddingOuter: 2,
  labelColorType: 'dataContrast',
  squarifyRatio: 1.618034, // 黃金比例
  sort: (a, b) => (b.value ?? 0) - (a.value ?? 0),
  drilldown: false
}
DEFAULT_HIERARCHY_PLOT_TREEMAP_PARAMS.sort.toString = () => `(a, b) => (b.value ?? 0) - (a.value ?? 0)`

export const DEFAULT_HIERARCHY_PLOT_SUNBURST_PARAMS: HierarchyPlotSunburstParams = {
  outerRadius: 0.95,
  innerRadius: 0.15,
  padAngle: 0.005,
  cornerRadius: 0,
  strokeColorType: 'background',
  strokeWidth: 1,
  labelVisible: true,
  labelColorType: 'dataContrast',
  sort: (a, b) => (b.value ?? 0) - (a.value ?? 0)
}
DEFAULT_HIERARCHY_PLOT_SUNBURST_PARAMS.sort.toString = () => `(a, b) => (b.value ?? 0) - (a.value ?? 0)`

export const DEFAULT_HIERARCHY_PLOT_ICICLE_PARAMS: HierarchyPlotIcicleParams = {
  direction: 'left-right',
  padding: 1,
  cornerRadius: 0,
  labelVisible: true,
  labelColorType: 'dataContrast',
  sort: (a, b) => (b.value ?? 0) - (a.value ?? 0)
}
DEFAULT_HIERARCHY_PLOT_ICICLE_PARAMS.sort.toString = () => `(a, b) => (b.value ?? 0) - (a.value ?? 0)`

export const DEFAULT_HIERARCHY_PLOT_TREE_PARAMS: HierarchyPlotTreeParams = {
  layout: 'horizontal',
  nodeRadius: 5,
  nodeStrokeColorType: 'background',
  nodeStrokeWidth: 1.5,
  linkColorType: 'primary',
  linkWidth: 1.5,
  linkOpacity: 0.28,
  labelVisible: true,
  labelColorType: 'primary',
  labelOffset: 8,
  sort: (a, b) => (b.value ?? 0) - (a.value ?? 0)
}
DEFAULT_HIERARCHY_PLOT_TREE_PARAMS.sort.toString = () => `(a, b) => (b.value ?? 0) - (a.value ?? 0)`

export const DEFAULT_HIERARCHY_PLOT_CIRCLE_PACK_PARAMS: HierarchyPlotCirclePackParams = {
  padding: 4,
  zoomable: true,
  strokeColorType: 'primary',
  strokeWidth: 1,
  labelVisible: true,
  labelColorType: 'dataContrast',
  sort: (a, b) => (b.value ?? 0) - (a.value ?? 0)
}
DEFAULT_HIERARCHY_PLOT_CIRCLE_PACK_PARAMS.sort.toString = () => `(a, b) => (b.value ?? 0) - (a.value ?? 0)`

export const DEFAULT_HIERARCHY_PLOT_FORCE_TREE_PARAMS: HierarchyPlotForceTreeParams = {
  nodeRadius: 6,
  nodeStrokeColorType: 'background',
  nodeStrokeWidth: 1.5,
  linkColorType: 'primary',
  linkWidth: 1.5,
  linkOpacity: 0.28,
  labelVisible: true,
  labelColorType: 'primary',
  labelOffset: 4,
  collapsible: true,
  expandDepth: 'all',
  force: {
    linkDistance: 60,
    chargeStrength: -240,
    velocityDecay: 0.4,
    collisionSpacing: 4
  }
}
