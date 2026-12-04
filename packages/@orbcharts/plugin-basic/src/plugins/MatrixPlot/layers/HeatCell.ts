import { validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import { DEFAULT_MATRIX_HEAT_CELL_PARAMS } from '../defaults'
import { matrixLayer } from '../graphics'

export const HeatCell = matrixLayer({
  name: 'HeatCell', defaultParams: DEFAULT_MATRIX_HEAT_CELL_PARAMS, initShow: true, layerIndex: LAYER_INDEX_OF_GRAPHIC,
  validator: p => validateObject(p, { cellGap: { toBe: 'non-negative number', test: v => Number.isFinite(v) && v >= 0 } })
}, false, (data, bounds, { cellGap }) => data.cells.map(({ datum, column, row, fraction }) => ({
  datum, x: bounds.left + (column + fraction / 2) * bounds.width, y: bounds.top + (row + 0.5) * bounds.height,
  width: bounds.width * fraction - cellGap, height: bounds.height - cellGap, opacity: 1
})))
