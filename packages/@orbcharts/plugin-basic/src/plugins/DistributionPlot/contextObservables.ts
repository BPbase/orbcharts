import { extent } from 'd3'
import type { ModelDatumMultivariate } from '@orbcharts/core'
import { getDimensionNames, getDimensionValues, resolveDimensionIndexes } from '../../utils/dimensions'
import { distributionBins, summarizeBox } from './statistics'
import type { DistributionData, DistributionPlotPluginParams, DistributionPlotBoxPlotParams, DistributionPlotHistogramParams, DistributionSeries, Sample } from './types'

export function computeDistribution(rows: ModelDatumMultivariate[][], params: DistributionPlotPluginParams,
  count: DistributionPlotHistogramParams['binCount'] | undefined, boxDimensions: DistributionPlotBoxPlotParams['boxDimensions'] | undefined, stripActive: boolean): DistributionData & { histogramActive: boolean } {
  const names = getDimensionNames(rows)
  const [sampleIndex] = resolveDimensionIndexes(params.sampleDimensions, names, 1)
  const boxIndexes = boxDimensions && boxDimensions !== 'auto' ? resolveDimensionIndexes(boxDimensions, names, 5) : undefined
  const groups: DistributionSeries[] = []
  const values: number[] = []
  for (const series of rows) {
    const samples: Sample[] = []
    const boxes: DistributionSeries['boxes'] = []
    for (const datum of series) {
      if (!params.visibleFilter(datum)) continue
      const value = datum.multivariate[sampleIndex]?.value
      if ((stripActive || count !== undefined || boxDimensions === 'auto') && value != null && Number.isFinite(value)) {
        samples.push({ datum, value })
        values.push(value)
      }
      if (boxIndexes) {
        const five = getDimensionValues(datum, boxIndexes)
        if (five.every((v): v is number => v != null && Number.isFinite(v)) && five.every((v, i) => i === 0 || five[i - 1] <= v)) {
          const [low, q1, median, q3, high] = five
          boxes.push({ summary: { low, q1, median, q3, high }, datum, outliers: [] })
          values.push(low, high)
        }
      }
    }
    if (boxDimensions === 'auto' && samples.length) {
      const summary = summarizeBox(samples.map(s => s.value))!
      boxes.push({ summary, datum: samples[0].datum, outliers: samples.filter(s => s.value < summary.low || s.value > summary.high) })
    }
    if (samples.length || boxes.length) groups.push({ name: series[0].series, samples, boxes, bins: [] })
  }
  let maxCount = 0
  if (count !== undefined && groups.some(g => g.samples.length)) {
    const bins = distributionBins(groups.flatMap(g => g.samples), count)
    const bySeries = new Map(groups.map(g => [g.name, g]))
    for (const g of groups) g.bins = bins.map((b): DistributionSeries['bins'][number] => ({ low: b.x0!, high: b.x1!, samples: [] }))
    bins.forEach((b, i) => {
      values.push(b.x0!, b.x1!)
      for (const sample of b) {
        const members = bySeries.get(sample.datum.series)!.bins[i].samples
        members.push(sample)
        maxCount = Math.max(maxCount, members.length)
      }
    })
  }
  const [low, high] = extent(values)
  const domain: [number, number] = low === undefined ? [0, 1] : low === high ? [low - 0.5, high + 0.5] : [low, high]
  return { groups, domain, maxCount, histogramActive: count !== undefined }
}
