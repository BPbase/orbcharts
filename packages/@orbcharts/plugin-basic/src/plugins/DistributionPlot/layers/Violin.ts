import { mean, median, min, max } from 'd3'
import { validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_GRAPHIC_GROUND } from '../../../const/layerIndex'
import { DEFAULT_VIOLIN_PARAMS } from '../defaults'
import { distributionLayer, labelValidator, summaryDatum, valueScale, type Mark } from '../graphics'
import {
  buildViolinPath,
  createDensityThresholds,
  kernelDensityEstimate
} from '../kde'

/** 小提琴圖（#91）：以核密度估計繪製對稱分布輪廓，置於 BoxPlot 下層以便疊合顯示。 */
export const Violin = distributionLayer(
  {
    name: 'Violin',
    defaultParams: DEFAULT_VIOLIN_PARAMS,
    initShow: false,
    layerIndex: LAYER_INDEX_OF_GRAPHIC_GROUND,
    validator: p => validateObject(p, {
      countLabel: labelValidator, meanLabel: labelValidator, medianLabel: labelValidator, minLabel: labelValidator, maxLabel: labelValidator,
      bandwidth: {
        toBe: 'positive number | "auto"',
        test: v => v === 'auto' || (typeof v === 'number' && Number.isFinite(v) && v > 0)
      },
      fillOpacity: {
        toBe: 'number between 0 and 1',
        test: v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1
      },
      strokeWidth: {
        toBe: 'non-negative number',
        test: v => typeof v === 'number' && Number.isFinite(v) && v >= 0
      }
    })
  },
  (data, layout, params, locale) => {
    if (!data.groups.length) return []
    const scale = valueScale(data.domain, layout.width)
    const thresholds = createDensityThresholds(data.domain, 64)
    if (thresholds.length < 2) return []

    const densities = data.groups.map(group =>
      group.samples.length
        ? kernelDensityEstimate(group.samples.map(s => s.value), thresholds, params.bandwidth)
        : []
    )
    const maxDensity = densities.reduce(
      (best, pts) => pts.reduce((m, pt) => Math.max(m, pt.density), best),
      0
    )
    if (maxDensity <= 0) return []

    const rowH = layout.height / data.groups.length
    const maxHalfHeight = Math.max(4, rowH * 0.42)
    const marks: Mark[] = []

    data.groups.forEach((group, i) => {
      if (!group.samples.length || !densities[i].length) return
      const vals = group.samples.map(s => s.value)
      const pathStr = buildViolinPath(densities[i], scale, maxDensity, maxHalfHeight)
      if (!pathStr) return
      const firstDatum = group.samples[0].datum
      marks.push({
        key: `violin/${group.name}`,
        datum: summaryDatum(firstDatum, group.name, params, locale, {
          Count: vals.length,
          Mean: Number((mean(vals) ?? 0).toFixed(2)),
          Median: Number((median(vals) ?? 0).toFixed(2)),
          Min: min(vals) ?? 0,
          Max: max(vals) ?? 0
        }),
        members: group.samples.map(s => s.datum),
        x: 0,
        y: rowH * (i + 0.5),
        path: pathStr,
        fillOpacity: params.fillOpacity,
        strokeWidth: params.strokeWidth
      })
    })
    return marks
  },
  (ctx, p) => ctx.setSampleLayerActive('Violin', !!p)
)
