import { path } from 'd3'
import { validateObject } from '@orbcharts/core'
import { isDimensionsParam } from '../../../utils/dimensions'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import { DEFAULT_BOX_PLOT_PARAMS } from '../defaults'
import { circlePath, distributionLayer, labelValidator, summaryDatum, valueScale, type Mark } from '../graphics'

export const BoxPlot = distributionLayer({
  name: 'BoxPlot', defaultParams: DEFAULT_BOX_PLOT_PARAMS, initShow: false, layerIndex: LAYER_INDEX_OF_GRAPHIC,
  validator: p => validateObject(p, {
    lowLabel: labelValidator, q1Label: labelValidator, medianLabel: labelValidator, q3Label: labelValidator, highLabel: labelValidator,
    boxDimensions: { toBe: 'auto | [low, q1, median, q3, high]', test: v => isDimensionsParam(v, 5) }
  })
}, (data, layout, params, locale) => {
  const scale = valueScale(data.domain, layout.width)
  const row = layout.height / data.groups.length
  return data.groups.flatMap((group, i) => group.boxes.flatMap(({ summary, datum, outliers }, j) => {
    const { low, q1, median, q3, high } = summary
    const height = row / group.boxes.length
    const half = Math.min(24, height * 0.28)
    const y = row * i + height * (j + 0.5)
    const p = path()
    p.moveTo(scale(low), -half / 2)
    p.lineTo(scale(low), half / 2)
    p.moveTo(scale(low), 0)
    p.lineTo(scale(q1), 0)
    p.rect(scale(q1), -half, scale(q3) - scale(q1), 2 * half)
    p.moveTo(scale(median), -half)
    p.lineTo(scale(median), half)
    p.moveTo(scale(q3), 0)
    p.lineTo(scale(high), 0)
    p.moveTo(scale(high), -half / 2)
    p.lineTo(scale(high), half / 2)
    const marks: Mark[] = [{ key: 'box/' + datum.id, datum: summaryDatum(datum, group.name, params, locale, { Low: low, Q1: q1, Median: median, Q3: q3, High: high }),
      members: params.boxDimensions === 'auto' ? group.samples.map(s => s.datum) : undefined,
      x: 0, y, path: p.toString(), fillOpacity: 0.3, strokeWidth: 2 }]
    for (const s of outliers) marks.push({ key: 'outlier/' + s.datum.id, datum: s.datum, x: scale(s.value), y, radius: 3.5, path: circlePath(3.5) })
    return marks
  }))
}, (ctx, params) => ctx.setBoxDimensions(params?.boxDimensions))
