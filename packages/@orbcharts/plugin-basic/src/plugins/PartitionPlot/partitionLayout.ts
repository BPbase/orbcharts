// 以累計占比取整，正值資料固定分完 100 格。
export function waffleCounts(values: number[]): number[] {
  const total = values.reduce((sum, v) => sum + Math.max(0, v), 0)
  let cumulative = 0
  let assigned = 0
  return values.map(value => {
    cumulative += Math.max(0, value)
    const end = total ? Math.round(100 * cumulative / total) : 0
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
