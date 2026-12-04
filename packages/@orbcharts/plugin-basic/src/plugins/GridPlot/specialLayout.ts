import type { StackLayout } from '../../utils/stackLayout'
import type { GridPlotLineParams } from './types'

interface Sample {
  category: string
  value: number | null
  visible: boolean
}

export function waterfallSteps<T extends Sample>(series: T[], subtotals: ReadonlySet<string>) {
  let total = 0
  return series.map(datum => {
    if (!datum.visible || datum.value == null || !Number.isFinite(datum.value)) return null
    if (subtotals.has(datum.category)) return { start: 0, end: total, subtotal: true }
    const start = total
    total += datum.value
    return { start, end: total, subtotal: false }
  })
}

export function accumulateSeries<T extends Sample>(series: T[], mode: GridPlotLineParams['accumulate']): T[] {
  if (!mode || mode === 'none') return series
  const steps = waterfallSteps(series, new Set())
  const total = steps.reduce((last, step) => step?.end ?? last, 0)
  return series.map((datum, i) => {
    const step = steps[i]
    let value = step?.end ?? null
    if (value != null && mode === 'percent') value = total !== 0 ? value / total : null
    return { ...datum, value }
  })
}

/** 各類別寬度佔總量的比例；同一類別內由下往上堆疊正值。 */
export function mosaicCells<T extends { categoryIndex: number, value: number | null }>(points: T[]) {
  const columns = new Map<number, T[]>()
  let total = 0
  for (const p of points) {
    if (p.value == null || !Number.isFinite(p.value) || p.value <= 0) continue
    const column = columns.get(p.categoryIndex) ?? []
    column.push(p)
    columns.set(p.categoryIndex, column)
    total += p.value
  }
  const cells: { datum: T, left: number, right: number, bottom: number, top: number }[] = []
  let offset = 0
  for (const [, column] of [...columns].sort(([a], [b]) => a - b)) {
    const sum = column.reduce((n, p) => n + p.value!, 0)
    let height = 0
    for (const datum of column) {
      cells.push({ datum, left: offset / total, right: (offset + sum) / total,
        bottom: height / sum, top: (height + datum.value!) / sum })
      height += datum.value!
    }
    offset += sum
  }
  return cells
}

/** 在新算出的堆疊中將指定系列置於零點兩側，其餘系列向外排列。 */
export function centerStackSeries(layout: StackLayout, rows: { series: string }[][], name: string) {
  const index = rows.findIndex(row => row[0]?.series === name)
  if (index < 0) return
  for (const [column, center] of layout.data[index].entries()) {
    const amount = center.stackEnd - center.stackStart
    if (!amount) continue
    const half = Math.abs(amount) / 2
    let negative = -half
    let positive = half
    for (const row of layout.data) {
      const cell = row[column]
      if (!cell || cell.stackGroupIndex !== center.stackGroupIndex) continue
      const width = cell.stackEnd - cell.stackStart
      if (cell === center) {
        cell.stackStart = -Math.sign(amount) * half
        cell.stackEnd = Math.sign(amount) * half
      } else if (width < 0) {
        cell.stackStart = negative
        negative += width
        cell.stackEnd = negative
      } else {
        cell.stackStart = positive
        positive += width
        cell.stackEnd = positive
      }
    }
  }
}
