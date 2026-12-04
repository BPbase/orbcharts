import { validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_GRAPHIC_COVER } from '../../../const/layerIndex'
import { getDatumColor } from '../../../utils/orbchartsUtils'
import { DEFAULT_PARTITION_PLOT_INDICATOR_PARAMS } from '../defaults'
import { partitionLayer } from '../partitionMarks'
import { makePieData } from '../utils'

export const Indicator = partitionLayer({
  name: 'Indicator', defaultParams: DEFAULT_PARTITION_PLOT_INDICATOR_PARAMS, initShow: false, layerIndex: LAYER_INDEX_OF_GRAPHIC_COVER,
  validator: params => validateObject(params, {
    startAngle: { toBeTypes: ['number'] }, endAngle: { toBeTypes: ['number'] },
    radius: { toBe: 'non-negative number', test: v => Number.isFinite(v) && v >= 0 },
    size: { toBe: 'non-negative number', test: v => Number.isFinite(v) && v >= 0 },
    value: { toBeTypes: ['number'] },
    indicatorType: { toBe: 'line | needle | pin | triangle', test: v => ['line', 'needle', 'pin', 'triangle'].includes(v) },
    colorType: { toBe: 'ColorType', test: v => ['none','data','primary','secondary','dataContrast','background','positive','negative'].includes(v) }
  })
}, ({ data, params, box, theme }) => {
  const slices = makePieData({ data, startAngle: params.startAngle, endAngle: params.endAngle })
    .filter(s => s.value > 0).sort((a, b) => a.index - b.index)
  const total = slices.reduce((sum, s) => sum + s.value, 0)
  if (!total) return []
  let remaining = Math.max(0, Math.min(total, params.value))
  const slice = slices.find(s => {
    if (remaining <= s.value) return true
    remaining -= s.value
    return false
  }) ?? slices[slices.length - 1]
  const angle = slice.startAngle + (slice.endAngle - slice.startAngle) * Math.min(1, remaining / slice.value)
  const datum = slice.data
  const r = Math.min(box.width, box.height) * params.radius / 2, w = params.size / 2
  const paths = {
    needle: `M0,${-r}L${w},0L0,${w}L${-w},0Z`,
    line: `M${-w},0V${-r}H${w}V0Z`,
    triangle: `M0,${-r}l${w},${2*w}h${-2*w}Z`,
    pin: `M0,0L${-w},${-r}a${w},${w} 0 1,1 ${2*w},0Z`
  }
  return [{ key: 'indicator', datum, x: 0, y: 0, angle: angle * 180 / Math.PI,
    color: getDatumColor({ datum, theme, colorType: params.colorType }), path: paths[params.indicatorType] }]
})
