import type { PartitionPlotWaffleParams } from './types'

const MAX_WAFFLE_CELLS = 10_000

export function waffleCapacity(columns: number, rows: number): number {
  if (![columns, rows].every(n => Number.isSafeInteger(n) && n > 0)) return 0
  const capacity = columns * rows
  if (capacity > MAX_WAFFLE_CELLS) {
    console.warn(`[OrbCharts] Waffle skipped: gridColumns × gridRows (${columns} × ${rows}) exceeds the limit of ${MAX_WAFFLE_CELLS} cells per panel. Reduce gridColumns or gridRows.`)
    return 0
  }
  return capacity
}

/** Round cumulative boundaries so adjacent values share the same cell boundary. */
export function waffleCounts(values: number[], capacity: number, mode: PartitionPlotWaffleParams['valueMode'], visibleTotal: number): number[] {
  let cumulative = 0
  let assigned = 0
  return values.map(value => {
    cumulative += Math.max(0, value)
    const units = mode === 'count' ? cumulative : visibleTotal > 0 ? (cumulative / visibleTotal) * capacity : 0
    const end = Math.min(capacity, Math.round(units))
    const count = end - assigned
    assigned = end
    return count
  })
}

export function funnelStages<T extends { value: number | null }>(data: T[]) {
  const sorted = data.filter(d => d.value != null && d.value > 0).sort((a, b) => b.value! - a.value!)
  return sorted.map((datum, i) => ({
    datum,
    top: datum.value! / sorted[0].value!,
    bottom: (sorted[i + 1]?.value ?? datum.value!) / sorted[0].value!,
    conversion: i ? datum.value! / sorted[i - 1].value! : 1
  }))
}
