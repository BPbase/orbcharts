import { validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import { DEFAULT_WAFFLE_PARAMS } from '../defaults'
import { partitionLayer } from '../partitionMarks'
import { waffleCounts } from '../partitionLayout'

export const Waffle = partitionLayer({
  name: 'Waffle', defaultParams: DEFAULT_WAFFLE_PARAMS, initShow: false, layerIndex: LAYER_INDEX_OF_GRAPHIC,
  validator: params => validateObject(params, { iconPath: { toBeTypes: ['string'] } })
}, ({ data, box, params }) => {
  const counts = waffleCounts(data.map(d => d.value ?? 0))
  const cell = Math.min(box.width, box.height) / 10
  const path = params.iconPath === 'auto' ? 'M0,0H1V1H0Z' : params.iconPath
  let index = 0
  return data.flatMap((datum, i) => Array.from({ length: counts[i] }, () => {
    const slot = index++
    return {
      key: String(slot), datum, path, color: datum.color, scale: cell * 0.9,
      x: (slot % 10 - 4.95) * cell, y: (4.05 - Math.floor(slot / 10)) * cell
    }
  }))
})
