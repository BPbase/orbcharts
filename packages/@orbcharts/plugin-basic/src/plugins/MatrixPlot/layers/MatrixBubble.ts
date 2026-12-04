import { extent, scaleLinear, scalePow } from 'd3'
import { validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import { DEFAULT_MATRIX_BUBBLE_PARAMS } from '../defaults'
import { matrixLayer } from '../graphics'

export const MatrixBubble = matrixLayer({
  name: 'MatrixBubble', defaultParams: DEFAULT_MATRIX_BUBBLE_PARAMS, initShow: false, layerIndex: LAYER_INDEX_OF_GRAPHIC + 1,
  validator: p => validateObject(p, {
    sizeAdjust: { toBe: '0–1', test: v => Number.isFinite(v) && v >= 0 && v <= 1 },
    arcScaleType: { toBe: 'area | radius', test: v => v === 'area' || v === 'radius' },
    valueLinearOpacity: { toBe: '[opacity, opacity]', test: v => Array.isArray(v) && v.length === 2 && v.every(n => Number.isFinite(n) && n >= 0 && n <= 1) },
    showZeroValue: { toBeTypes: ['boolean'] }
  })
}, true, (data, bounds, params) => {
  const [low = 0, high = 0] = extent(data.cells, c => c.datum.value!)
  const size = scalePow().domain([0, Math.max(1, Math.abs(low), Math.abs(high))])
    .exponent(params.arcScaleType === 'area' ? 0.5 : 1)
  const opacity = scaleLinear().domain([Math.min(low, 0), Math.max(high, 0)]).range(params.valueLinearOpacity)
  return data.cells.filter(c => c.datum.value != null && (params.showZeroValue || c.datum.value !== 0)).map(({ datum, column, row, fraction }) => {
    const maxRadius = Math.min(bounds.width * fraction, bounds.height) * params.sizeAdjust / 2
    const minRadius = Math.min(2, maxRadius)
    const radius = minRadius + (maxRadius - minRadius) * size(Math.abs(datum.value!))
    return { datum, width: radius * 2, height: radius * 2, x: bounds.left + (column + fraction / 2) * bounds.width,
      y: bounds.top + (row + 0.5) * bounds.height, opacity: opacity(datum.value!) }
  })
})
