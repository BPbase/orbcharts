import { DEFAULT_VISIBLE_SERIES } from '../../../../../shared/visibleSeries'
import { DEFAULT_MOTION_DURATIONS } from '../../../../../shared/motion'
import type { ModelDatumSeries } from '@orbcharts/core'
import type { OrbitPlotPluginParams, OrbitPlotOrbitBubbleParams, OrbitPlotOrbitRingParams } from './types'

export const DEFAULT_ORBIT_PLOT_PARAMS: OrbitPlotPluginParams = {
  graphicRenderer: 'canvas',
  radiusBy: 'series',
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
  visibleFilter: (datum: ModelDatumSeries) => true,
  datasetIndex: 0
}
DEFAULT_ORBIT_PLOT_PARAMS.visibleFilter.toString = () => '(datum) => true'

export const DEFAULT_ORBIT_BUBBLE_PARAMS: OrbitPlotOrbitBubbleParams = {
  force: {
    strength: 0.3,
    velocityDecay: 0.3,
    collisionSpacing: 2
  },
  bubbleLabel: {
    labelFn: d => String(d.name),
    colorType: 'dataContrast',
    fillRate: 0.8
  }
}
DEFAULT_ORBIT_BUBBLE_PARAMS.bubbleLabel.labelFn.toString = () => 'd => String(d.name)'

export const DEFAULT_ORBIT_RING_PARAMS: OrbitPlotOrbitRingParams = {
  lineColorType: 'secondary',
  lineWidth: 1,
  lineDashArray: '4, 4',
  labelVisible: true,
  labelColorType: 'primary',
  ticks: 'auto',
  labelFormat: 'auto'
}
