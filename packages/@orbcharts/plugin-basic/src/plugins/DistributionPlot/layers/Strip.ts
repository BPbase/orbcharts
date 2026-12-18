import { validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_GRAPHIC_COVER } from '../../../const/layerIndex'
import { DEFAULT_STRIP_PARAMS } from '../defaults'
import { circlePath, distributionLayer, valueScale } from '../graphics'
import { jitterFraction } from '../statistics'

export const Strip = distributionLayer({
  name: 'Strip', defaultParams: DEFAULT_STRIP_PARAMS, initShow: false, layerIndex: LAYER_INDEX_OF_GRAPHIC_COVER,
  validator: p => validateObject(p, { radius: { toBe: 'non-negative number', test: v => Number.isFinite(v) && v >= 0 } })
}, (data, layout, params) => {
  const scale = valueScale(data.domain, layout.width)
  const row = layout.height / data.groups.length
  const path = circlePath(params.radius)
  return data.groups.flatMap((group, i) => group.samples.map(({ datum, value }) => ({
    key: datum.id, datum, path, radius: params.radius, x: scale(value), y: row * (i + 0.5) + jitterFraction(datum.id) * Math.max(0, row * 0.66 - 2 * params.radius)
  })))
}, (ctx, p) => ctx.setStripActive(!!p))
