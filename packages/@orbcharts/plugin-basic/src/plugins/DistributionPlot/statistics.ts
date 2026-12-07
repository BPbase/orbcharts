import { bin, quantileSorted } from 'd3'

export interface BoxSummary { low: number, q1: number, median: number, q3: number, high: number }

/** 四分位數採 d3 的線性插值。鬚端落在 1.5 IQR 圍籬內最外側的樣本。 */
export function summarizeBox(values: readonly number[]): BoxSummary | undefined {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b)
  if (!sorted.length) return
  const q1 = quantileSorted(sorted, 0.25)!, median = quantileSorted(sorted, 0.5)!, q3 = quantileSorted(sorted, 0.75)!
  const fence = 1.5 * (q3 - q1)
  return { low: sorted.find(v => v >= q1 - fence)!, q1, median, q3, high: sorted.findLast(v => v <= q3 + fence)! }
}

/** 所有系列共用 d3.bin 的邊界，空箱也保留。 */
export function distributionBins<T extends { value: number }>(samples: T[], count: number | 'auto') {
  const histogram = bin<T, number>().value(d => d.value)
  if (count !== 'auto') histogram.thresholds(count)
  return histogram(samples.filter(s => Number.isFinite(s.value)))
}

export function jitterFraction(id: string) {
  let hash = 2166136261
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619)
  // 混合高低位元，讓僅末位不同的連號 ID 也有分散的偏移。
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b)
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35)
  hash ^= hash >>> 16
  return (hash >>> 0) / 0xffffffff - 0.5
}
