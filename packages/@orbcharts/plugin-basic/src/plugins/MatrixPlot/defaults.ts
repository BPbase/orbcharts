import type { MatrixPlotPluginParams, MatrixPlotHeatCellParams, MatrixPlotMatrixBubbleParams } from './types'

export const DEFAULT_MATRIX_PLOT_PARAMS: MatrixPlotPluginParams = {
  layout: 'grid',
  graphicRenderer: 'canvas',
  categoryLink: 'auto',
  datasetIndex: 0,
  visibleFilter: () => true,
  styles: {
    padding: { left: 20, right: 20, top: 20, bottom: 20 },
    highlightTarget: 'datum', highlightDefault: null, unhighlightedOpacity: 0.3,
    transitionDuration: 300, transitionEase: 'easeCubic'
  }
}
export const DEFAULT_MATRIX_HEAT_CELL_PARAMS: MatrixPlotHeatCellParams = { cellGap: 2 }
export const DEFAULT_MATRIX_BUBBLE_PARAMS: MatrixPlotMatrixBubbleParams = {
  sizeAdjust: 0.8, arcScaleType: 'area', valueLinearOpacity: [0.5, 1], showZeroValue: false
}
