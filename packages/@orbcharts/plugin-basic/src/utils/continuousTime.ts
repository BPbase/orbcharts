// 時間尺度只影響呈現；資料的 categoryIndex 保留原始類別索引。
import type { ReversibleCategoryAxis } from '../types/PluginParams'

type TimedCategory = { categoryTime?: number | null; categoryIndex: number }
export interface GridCategoryScale extends ReversibleCategoryAxis {
  /** band 依資料點等距排列；time 依經過時間排列，適用於時間類別的 Line、LineArea、Point。 */
  scaleType?: 'band' | 'time'
}

export function timeDomain(row: readonly TimedCategory[], axis: ReversibleCategoryAxis): [number, number] {
  const [start, end] = axis.scaleDomain
  const times = row.filter(d => d.categoryTime != null && d.categoryIndex >= start
    && (end === 'max' || d.categoryIndex <= end)).map(d => d.categoryTime!).sort((a, b) => a - b)
  if (!times.length) return [0, 1]
  const first = times[0], last = times[times.length - 1]
  let gap = Infinity
  for (let i = 1; i < times.length; i++) {
    if (times[i] > times[i - 1]) gap = Math.min(gap, times[i] - times[i - 1])
  }
  const padding = first === last ? 43200000 : axis.scalePadding * gap
  return [Math.max(-8.64e15, first - padding), Math.min(8.64e15, last + padding)]
}

export function nearestTimeIndex(row: readonly TimedCategory[], time: number, domain: readonly number[]) {
  let best = -1, distance = Infinity
  row.forEach((datum, index) => {
    const t = datum.categoryTime
    if (t == null || t < domain[0] || t > domain[1]) return
    if (Math.abs(t - time) < distance) {
      best = index
      distance = Math.abs(t - time)
    }
  })
  return best
}
