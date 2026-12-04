import type { DistributionPlotPluginParams, DistributionPlotHistogramParams, DistributionPlotBoxPlotParams, DistributionPlotStripParams, DistributionPlotValueAxisParams } from './types'

export const DEFAULT_DISTRIBUTION_PLOT_PARAMS: DistributionPlotPluginParams = {
  graphicRenderer: 'canvas', datasetIndex: 0, sampleDimensions: 'auto', visibleFilter: () => true,
  styles: {
    padding: { top: 20, right: 20, bottom: 20, left: 20 }, highlightTarget: 'datum',
    highlightDefault: null, unhighlightedOpacity: 0.3, transitionDuration: 300, transitionEase: 'easeCubic'
  }
}
export const DEFAULT_HISTOGRAM_PARAMS: DistributionPlotHistogramParams = { binCount: 'auto' }
export const DEFAULT_BOX_PLOT_PARAMS: DistributionPlotBoxPlotParams = { boxDimensions: 'auto' }
export const DEFAULT_STRIP_PARAMS: DistributionPlotStripParams = { radius: 4 }
export const DEFAULT_DISTRIBUTION_VALUE_AXIS_PARAMS: DistributionPlotValueAxisParams = { tickFormat: 'auto' }
