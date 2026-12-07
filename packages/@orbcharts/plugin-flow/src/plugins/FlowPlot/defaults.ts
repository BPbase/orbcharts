import { DEFAULT_MOTION_DURATIONS } from '../../../../../shared/motion'
import type {
  FlowPlotPluginParams,
  FlowPlotSankeyParams,
  FlowPlotAlluvialParams
} from './types'

export const DEFAULT_FLOW_PLOT_PLUGIN_PARAMS: FlowPlotPluginParams = {
  styles: {
    padding: {
      top: 24,
      right: 24,
      bottom: 24,
      left: 24
    },
    highlightTarget: 'datum',
    highlightDefault: null,
    unhighlightedOpacity: 0.25,
    ...DEFAULT_MOTION_DURATIONS,
    transitionEase: 'easeCubic'
  },
  visibleFilter: () => true,
  datasetIndex: 0,
  graphicRenderer: 'canvas'
}
DEFAULT_FLOW_PLOT_PLUGIN_PARAMS.visibleFilter.toString = () => '() => true'

export const DEFAULT_FLOW_PLOT_SANKEY_PARAMS: FlowPlotSankeyParams = {
  nodeAlign: 'justify',
  nodeSort: 'none',
  nodeWidth: 16,
  nodePadding: 14,
  nodeBorderRadius: 2,
  nodeColorType: 'data',
  linkColorMode: 'gradient',
  linkOpacity: 0.45,
  linkHighlightOpacity: 0.8,
  labelVisible: true,
  labelOffset: 6,
  labelColorType: 'primary',
  labelPosition: 'auto',
  iterations: 6
}

export const DEFAULT_FLOW_PLOT_ALLUVIAL_PARAMS: FlowPlotAlluvialParams = {
  nodeAlign: 'left',
  nodeSort: 'none',
  nodeWidth: 12,
  nodePadding: 14,
  nodeBorderRadius: 1,
  nodeColorType: 'data',
  linkColorMode: 'source',
  linkOpacity: 0.55,
  linkHighlightOpacity: 0.85,
  labelVisible: true,
  labelOffset: 6,
  labelColorType: 'primary',
  labelPosition: 'auto',
  iterations: 6
}
