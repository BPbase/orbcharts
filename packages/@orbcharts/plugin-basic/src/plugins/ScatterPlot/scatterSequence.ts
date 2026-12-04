import { group } from 'd3'
import type { ModelDatumMultivariate } from '@orbcharts/core'
import type { ScatterPoint } from './annotationPanels'
import { getDimensionNames, resolveDimensionIndexes } from '../../utils/dimensions'

export function isDimension(value: unknown) {
  return typeof value === 'string' || (typeof value === 'number' && Number.isInteger(value) && value >= 0)
}

export function collectFrames(groups: ModelDatumMultivariate[][], dimension: string | number) {
  const [index] = resolveDimensionIndexes([dimension], getDimensionNames(groups), 1)
  const values = new Set<number>()
  for (const series of groups) {
    for (const datum of series) {
      const value = datum.multivariate[index]?.value
      if (value != null && Number.isFinite(value)) values.add(value)
    }
  }
  return { index, values: Array.from(values).sort((a, b) => a - b) }
}

/** 各系列獨立連線；排序維度缺值的點不參與連線，等值保留輸入順序。 */
export function orderedTrajectories(points: ScatterPoint[], dimension: string | number) {
  const series = group(points, point => point.datum.series)
  const lines: ScatterPoint[][] = []
  for (const items of series.values()) {
    if (dimension === 'auto') {
      if (items.length > 1) lines.push(items)
      continue
    }
    const [index] = resolveDimensionIndexes([dimension], items[0].datum.multivariate.map(d => d.name), 1)
    const sorted = items.flatMap(point => {
      const value = point.datum.multivariate[index]?.value
      return value != null && Number.isFinite(value) ? [{ point, value }] : []
    }).sort((a, b) => a.value - b.value)
    if (sorted.length > 1) lines.push(sorted.map(d => d.point))
  }
  return lines
}
