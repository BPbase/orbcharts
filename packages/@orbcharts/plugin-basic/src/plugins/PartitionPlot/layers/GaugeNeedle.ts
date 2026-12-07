import { validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_GRAPHIC_COVER } from '../../../const/layerIndex'
import { getDatumColor } from '../../../utils/orbchartsUtils'
import { DEFAULT_PARTITION_PLOT_GAUGE_NEEDLE_PARAMS } from '../defaults'
import { partitionLayer } from '../partitionMarks'
import { indicatorGeometry } from '../indicatorGeometry'

export const GaugeNeedle = partitionLayer({
  name: 'GaugeNeedle', defaultParams: DEFAULT_PARTITION_PLOT_GAUGE_NEEDLE_PARAMS, initShow: false, layerIndex: LAYER_INDEX_OF_GRAPHIC_COVER,
  validator: params => validateObject(params, {
    startAngle: { toBeTypes: ['number'] }, endAngle: { toBeTypes: ['number'] },
    radius: { toBe: 'non-negative number', test: v => Number.isFinite(v) && v >= 0 },
    size: { toBe: 'non-negative number', test: v => Number.isFinite(v) && v >= 0 },
    value: { toBeTypes: ['number'] },
    indicatorType: { toBe: 'line | needle | pin | triangle', test: v => ['line', 'needle', 'pin', 'triangle'].includes(v) },
    colorType: { toBe: 'ColorType', test: v => ['none','data','primary','secondary','dataContrast','background','positive','negative'].includes(v) }
  })
}, ({ data, params, box, theme }) => {
  const geometry = indicatorGeometry(data, params, box)
  if (!geometry) return []
  return [{ key: 'indicator', ...geometry, x: 0, y: 0,
    color: getDatumColor({ datum: geometry.datum, theme, colorType: params.colorType }) }]
})
