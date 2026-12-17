import { validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_GRAPHIC_GROUND } from '../../../const/layerIndex'
import { DEFAULT_HISTOGRAM_PARAMS } from '../defaults'
import { distributionLayer, histogramRowBounds, labelValidator, summaryDatum, valueScale } from '../graphics'

export const Histogram = distributionLayer({
  name: 'Histogram', defaultParams: DEFAULT_HISTOGRAM_PARAMS, initShow: true, layerIndex: LAYER_INDEX_OF_GRAPHIC_GROUND,
  validator: p => validateObject(p, {
    fromLabel: labelValidator, toLabel: labelValidator, countLabel: labelValidator,
    binCount: { toBe: 'positive integer | auto', test: v => v === 'auto' || (Number.isSafeInteger(v) && v > 0) }
  })
}, (data, layout, params, locale) => {
  const scale = valueScale(data.domain, layout.width)
  const row = layout.height / data.groups.length
  const bounds = histogramRowBounds(row)
  return data.groups.flatMap((group, i) => group.bins.flatMap(bin => {
    if (!bin.samples.length) return []
    const x = scale(bin.low), end = scale(bin.high)
    const width = end === x ? Math.min(12, layout.width) : Math.max(0.5, end - x - 1)
    const height = (bounds.bottom - bounds.top) * bin.samples.length / data.maxCount
    const members = bin.samples.map(s => s.datum)
    return [{ key: JSON.stringify([group.name, bin.low]), datum: summaryDatum(members[0], group.name, params, locale, { From: bin.low, To: bin.high, Count: members.length }),
      members, x: end === x ? x - width / 2 : x, y: row * i + bounds.bottom, path: `M0,0h${width}v${-height}h${-width}Z` }]
  }))
}, (ctx, params) => ctx.setHistogramBins(params?.binCount))
