import { NUMERIC_AXIS_STYLE } from '../../const/axisDefaults'
import { DEFAULT_MOTION_DURATIONS } from '../../../../../shared/motion'
import { defaultPositionedAxisTitle } from '../../utils/axisTitle'
import type {
  DistributionPlotPluginParams,
  DistributionPlotHistogramParams,
  DistributionPlotBoxPlotParams,
  DistributionPlotStripParams,
  DistributionPlotValueAxisParams,
  DistributionPlotSwarmBubbleParams,
  DistributionPlotBeeswarmParams,
  DistributionPlotViolinParams,
  DistributionPlotRidgelineParams
} from './types'

export const DEFAULT_DISTRIBUTION_PLOT_PARAMS: DistributionPlotPluginParams = {
  graphicRenderer: 'canvas', datasetIndex: 0, sampleDimensions: 'auto', visibleFilter: () => true,
  styles: {
    padding: { top: 20, right: 20, bottom: 20, left: 20 }, highlightTarget: 'datum',
    highlightDefault: null, unhighlightedOpacity: 0.3, ...DEFAULT_MOTION_DURATIONS, transitionEase: 'easeCubic'
  }
}
export const DEFAULT_HISTOGRAM_PARAMS: DistributionPlotHistogramParams = {
  fromLabel: 'auto', toLabel: 'auto', countLabel: 'auto',
  binCount: 'auto'
}
export const DEFAULT_BOX_PLOT_PARAMS: DistributionPlotBoxPlotParams = {
  lowLabel: 'auto', q1Label: 'auto', medianLabel: 'auto', q3Label: 'auto', highLabel: 'auto',
  boxDimensions: 'auto'
}
export const DEFAULT_STRIP_PARAMS: DistributionPlotStripParams = { radius: 4 }
export const DEFAULT_DISTRIBUTION_VALUE_AXIS_PARAMS: DistributionPlotValueAxisParams = { ...defaultPositionedAxisTitle, ...NUMERIC_AXIS_STYLE, tickFormat: 'auto' }
export const DEFAULT_SWARM_BUBBLE_PARAMS: DistributionPlotSwarmBubbleParams = {
  radiusRange: [5, 14],
  sizeDimension: 'auto',
  collisionSpacing: 1.5
}
export const DEFAULT_BEESWARM_PARAMS: DistributionPlotBeeswarmParams = {
  radius: 4.5,
  collisionSpacing: 1.5
}
export const DEFAULT_VIOLIN_PARAMS: DistributionPlotViolinParams = {
  countLabel: 'auto', meanLabel: 'auto', medianLabel: 'auto', minLabel: 'auto', maxLabel: 'auto',
  bandwidth: 'auto',
  fillOpacity: 0.35,
  strokeWidth: 1.5
}
export const DEFAULT_RIDGELINE_PARAMS: DistributionPlotRidgelineParams = {
  countLabel: 'auto', meanLabel: 'auto', medianLabel: 'auto', minLabel: 'auto', maxLabel: 'auto',
  bandwidth: 'auto',
  overlap: 1.5,
  fillOpacity: 0.72,
  strokeWidth: 1.5
}
