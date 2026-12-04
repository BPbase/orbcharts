import { validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import { createNumberFormatter } from '../../../utils/format'
import { getDatumColor } from '../../../utils/orbchartsUtils'
import { DEFAULT_FUNNEL_PARAMS } from '../defaults'
import { funnelStages } from '../partitionLayout'
import { partitionLayer } from '../partitionMarks'

export const Funnel = partitionLayer({
  name: 'Funnel', defaultParams: DEFAULT_FUNNEL_PARAMS, initShow: false, layerIndex: LAYER_INDEX_OF_GRAPHIC,
  validator: params => validateObject(params, { labelVisible: { toBeTypes: ['boolean'] } })
}, ({ data, params, box, locale, theme, fontSize }) => {
  const stages = funnelStages(data)
  const height = box.height / stages.length
  const half = Math.max(0, height / 2 - Math.min(1, height / 10))
  const percent = createNumberFormatter('percent', locale)
  return stages.map(({ datum, top, bottom, conversion }, i) => {
    const a = top * box.width / 2, b = bottom * box.width / 2
    return {
      key: datum.id, datum, color: datum.color, x: 0, y: (i + 0.5) * height - box.height / 2,
      path: `M${-a},${-half}H${a}L${b},${half}H${-b}Z`,
      label: params.labelVisible ? `${datum.name} · ${percent(conversion)}` : '',
      labelColor: getDatumColor({ datum, colorType: 'dataContrast', theme }), fontSize: Math.min(fontSize, height * 0.7)
    }
  })
})
