import { DEFAULT_VISIBLE_SERIES } from '../../../../../shared/visibleSeries'
import { DEFAULT_MOTION_DURATIONS } from '../../../../../shared/motion'
import { defaultPositionedAxisTitle } from '../../utils/axisTitle'
import type {
  PolarPlotPluginParams,
  PolarPlotPolarAxisParams,
  PolarPlotRadarParams,
  PolarPlotRadialBarParams,
  PolarPlotRadialStackedBarParams
} from './types'

export const DEFAULT_POLAR_PLOT_PARAMS: PolarPlotPluginParams = {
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
  visibleFilter: (_datum) => true,
  datasetIndex: 0,
  graphicRenderer: 'canvas',
  startAngle: 0,
  endAngle: Math.PI * 2,
  innerRadius: 'auto',
  outerRadius: 0.8,
  valueScale: {
    scaleDomain: ['auto', 'auto']
  },
  stackNormalize: false,
  stackOffset: 'none',
  stackGroups: 'all'
}
DEFAULT_POLAR_PLOT_PARAMS.visibleFilter.toString = () => '(_datum) => true'

export const DEFAULT_POLAR_AXIS_PARAMS: PolarPlotPolarAxisParams = {
  ...defaultPositionedAxisTitle,
  gridShape: 'auto',
  gridLineVisible: true,
  spokeLineVisible: true,
  gridLineColorType: 'secondary',
  gridLineDashArray: 'none',
  ticks: 5,
  tickTextVisible: true,
  tickVisible: true,
  tickFormat: 'auto',
  tickTextColorType: 'primary',
  tickColorType: 'primary',
  tickAngle: 0,
  categoryLabelVisible: true,
  categoryLabelColorType: 'primary',
  categoryLabelPadding: 14
}

export const DEFAULT_POLAR_RADAR_PARAMS: PolarPlotRadarParams = {
  lineCurve: 'curveLinearClosed',
  lineWidth: 2,
  fillVisible: true,
  fillOpacity: 0.2,
  pointVisible: true,
  pointRadius: 4
}

export const DEFAULT_POLAR_RADIAL_BAR_PARAMS: PolarPlotRadialBarParams = {
  padAngle: 0.06,
  barPadding: 0.015,
  cornerRadius: 3,
  strokeColorType: 'none',
  strokeWidth: 0
}

export const DEFAULT_POLAR_RADIAL_STACKED_BAR_PARAMS: PolarPlotRadialStackedBarParams = {
  padAngle: 0.08,
  barPadding: 0.02,
  cornerRadius: 2,
  strokeColorType: 'background',
  strokeWidth: 1
}
