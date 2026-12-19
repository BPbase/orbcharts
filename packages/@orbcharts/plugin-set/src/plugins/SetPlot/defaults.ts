import { DEFAULT_VISIBLE_SERIES } from '../../../../../shared/visibleSeries'
import { DEFAULT_MOTION_DURATIONS } from '../../../../../shared/motion'
import type { SetPlotPluginParams, SetPlotVennParams } from './types'

export const DEFAULT_SET_PLOT_PLUGIN_PARAMS: SetPlotPluginParams = {
  styles: {
    padding: {
      top: 24,
      right: 24,
      bottom: 24,
      left: 24
    },
    highlightTarget: 'datum',
    highlightDefault: null,
    unhighlightedOpacity: 0.3,
    ...DEFAULT_MOTION_DURATIONS,
    transitionEase: 'easeCubic'
  },
  visibleSeries: DEFAULT_VISIBLE_SERIES,
  visibleFilter: () => true,
  datasetIndex: 0,
  graphicRenderer: 'canvas'
}
DEFAULT_SET_PLOT_PLUGIN_PARAMS.visibleFilter.toString = () => '() => true'

export const DEFAULT_SET_PLOT_VENN_PARAMS: SetPlotVennParams = {
  intersectionSeparator: '&',
  fillOpacity: 0.45,
  strokeWidth: 2,
  strokeColorType: 'data',
  intersectionHighlightStrokeWidth: 2.5,
  orientation: Math.PI / 2,
  labelVisible: true,
  valueLabelVisible: true,
  labelColorType: 'primary'
}
