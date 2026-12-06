import { arc } from 'd3'
import { validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import { createNumberFormatter } from '../../../utils/format'
import { getDatumColor } from '../../../utils/orbchartsUtils'
import { DEFAULT_PROGRESS_RING_PARAMS } from '../defaults'
import { partitionLayer } from '../partitionMarks'

export const ProgressRing = partitionLayer({
  name: 'ProgressRing', defaultParams: DEFAULT_PROGRESS_RING_PARAMS, initShow: false, layerIndex: LAYER_INDEX_OF_GRAPHIC,
  validator: params => validateObject(params, {
    targetValue: { toBe: 'positive number', test: v => Number.isFinite(v) && v > 0 }
  })
}, ({ data, params, box, theme, locale }) => {
  if (!data.length) return []
  const radius = Math.min(box.width, box.height) * 0.425
  const ring = arc()
  const path = (start: number, end: number) => ring({ innerRadius: radius * 0.76, outerRadius: radius, startAngle: start * 2 * Math.PI, endAngle: end * 2 * Math.PI }) ?? ''
  let total = 0
  const segments = data.map(datum => {
    const start = Math.min(1, total / params.targetValue)
    total += Math.max(0, datum.value ?? 0)
    return { key: 'segment/' + datum.id, datum, x: 0, y: 0, color: datum.color, path: path(start, Math.min(1, total / params.targetValue)) }
  })
  const datum = data[0]
  const ratio = total / params.targetValue
  return [...segments, {
    key: 'track', datum, passive: true, x: 0, y: 0, path: path(Math.min(1, ratio), 1),
    color: getDatumColor({ datum, colorType: 'secondary', theme }),
    label: createNumberFormatter('percent', locale)(ratio), fontSize: radius * 0.32,
    labelColor: getDatumColor({ datum, colorType: 'primary', theme })
  }]
})
