import { mean, median, min, max } from 'd3'
import { validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import { DEFAULT_RIDGELINE_PARAMS } from '../defaults'
import { distributionLayer, labelValidator, summaryDatum, valueScale, type Mark } from '../graphics'
import {
  buildRidgelinePath,
  createDensityThresholds,
  kernelDensityEstimate
} from '../kde'

/** 山脊圖（#92）：多組核密度曲線依系列上下錯開並適度重疊。 */
export const Ridgeline = distributionLayer(
  {
    name: 'Ridgeline',
    defaultParams: DEFAULT_RIDGELINE_PARAMS,
    initShow: false,
    layerIndex: LAYER_INDEX_OF_GRAPHIC,
    validator: p => validateObject(p, {
      countLabel: labelValidator, meanLabel: labelValidator, medianLabel: labelValidator, minLabel: labelValidator, maxLabel: labelValidator,
      bandwidth: {
        toBe: 'positive number | "auto"',
        test: v => v === 'auto' || (typeof v === 'number' && Number.isFinite(v) && v > 0)
      },
      overlap: {
        toBe: 'number between 0.5 and 4',
        test: v => typeof v === 'number' && Number.isFinite(v) && v >= 0.5 && v <= 4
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

    const count = data.groups.length
    const usableH = Math.max(10, layout.height - 4)
    const overlap = Math.max(0.5, Math.min(4, params.overlap))
    const step = count > 1 ? usableH / (count - 1 + overlap) : 0
    const peakHeight = count > 1 ? step * overlap : usableH * 0.88

    const marks: Mark[] = []
    data.groups.forEach((group, i) => {
      if (!group.samples.length || !densities[i].length) return
      const vals = group.samples.map(s => s.value)
      const pathStr = buildRidgelinePath(densities[i], scale, maxDensity, peakHeight)
      if (!pathStr) return
      const firstDatum = group.samples[0].datum
      const yBase = count > 1 ? peakHeight + i * step : usableH
      marks.push({
        key: `ridgeline/${group.name}`,
        datum: summaryDatum(firstDatum, group.name, params, locale, {
          Count: vals.length,
          Mean: Number((mean(vals) ?? 0).toFixed(2)),
          Median: Number((median(vals) ?? 0).toFixed(2)),
          Min: min(vals) ?? 0,
          Max: max(vals) ?? 0
        }),
        members: group.samples.map(s => s.datum),
        x: 0,
        y: yBase,
        path: pathStr,
        fillOpacity: params.fillOpacity,
        strokeWidth: params.strokeWidth
      })
    })
    return marks
  },
  (ctx, p) => ctx.setSampleLayerActive('Ridgeline', !!p)
)
