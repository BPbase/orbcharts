import { DEFAULT_VISIBLE_SERIES } from '../../../../../shared/visibleSeries'
import { CARTESIAN_AXIS_STYLE } from '../../const/axisDefaults'
import { defaultPositionedAxisTitle } from '../../utils/axisTitle'
import type { MatrixAxisParams } from './types'
import { DEFAULT_MOTION_DURATIONS } from '../../../../../shared/motion'
import type { MatrixPlotPluginParams, MatrixPlotHeatCellParams, MatrixPlotMatrixBubbleParams } from './types'

export const DEFAULT_MATRIX_AXIS_PARAMS: MatrixAxisParams = {
  ...defaultPositionedAxisTitle, ...CARTESIAN_AXIS_STYLE
}

export const DEFAULT_MATRIX_PLOT_PARAMS: MatrixPlotPluginParams = {
  layout: 'grid',
  graphicRenderer: 'canvas',
  categoryLink: 'auto',
  datasetIndex: 0,
  visibleSeries: DEFAULT_VISIBLE_SERIES,
  visibleFilter: () => true,
  styles: {
    padding: { left: 20, right: 20, top: 20, bottom: 20 },
    highlightTarget: 'datum', highlightDefault: null, unhighlightedOpacity: 0.3,
    ...DEFAULT_MOTION_DURATIONS, transitionEase: 'easeCubic'
  }
}
export const DEFAULT_MATRIX_HEAT_CELL_PARAMS: MatrixPlotHeatCellParams = { cellGap: 2 }
export const DEFAULT_MATRIX_BUBBLE_PARAMS: MatrixPlotMatrixBubbleParams = {
  sizeFactor: 0.8, sizeScaleType: 'area', opacityRange: [0.5, 1], showZeroValue: false
}
