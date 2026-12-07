import type { ComputedDatumSeries } from '../../types/ComputedData'
import type { PartitionPlotGaugeNeedleParams } from './types'
import { makePieData } from './utils'

export function indicatorGeometry(data: ComputedDatumSeries[], params: PartitionPlotGaugeNeedleParams, box: { width: number, height: number }) {
  const slices = makePieData({ data, startAngle: params.startAngle, endAngle: params.endAngle })
    .filter(s => s.value > 0).sort((a, b) => a.index - b.index)
  const total = slices.reduce((sum, s) => sum + s.value, 0)
  if (!total) return null
  let remaining = Math.max(0, Math.min(total, params.value))
  const slice = slices.find(s => {
    if (remaining <= s.value) return true
    remaining -= s.value
    return false
  }) ?? slices[slices.length - 1]
  const angle = slice.startAngle + (slice.endAngle - slice.startAngle) * Math.min(1, remaining / slice.value)
  const r = Math.min(box.width, box.height) * params.radius / 2, w = params.size / 2
  const paths = {
    needle: `M0,${-r}L${w},0L0,${w}L${-w},0Z`,
    line: `M${-w},0V${-r}H${w}V0Z`,
    triangle: `M0,${-r}l${w},${2*w}h${-2*w}Z`,
    pin: `M0,0L${-w},${-r}a${w},${w} 0 1,1 ${2*w},0Z`
  }
  return { datum: slice.data, path: paths[params.indicatorType], angle: angle * 180 / Math.PI }
}
