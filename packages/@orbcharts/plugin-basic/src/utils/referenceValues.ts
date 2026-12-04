import { max, mean, median, min } from 'd3'

export type ReferenceValue = number | 'mean' | 'median' | 'min' | 'max'

export function isReferenceValue(value: unknown): value is ReferenceValue {
  return Number.isFinite(value) || value === 'mean' || value === 'median' || value === 'min' || value === 'max'
}

export function resolveReferenceValue(value: ReferenceValue, samples: number[]): number | undefined {
  if (typeof value === 'number') return value
  switch (value) {
    case 'mean': return mean(samples)
    case 'median': return median(samples)
    case 'min': return min(samples)
    case 'max': return max(samples)
  }
}

export function isLineDashArray(value: unknown): boolean {
  if (value === 'none') return true
  if (typeof value !== 'string') return false
  const lengths = value.trim().split(/\s*,\s*|\s+/)
  return lengths.every(length => /^\d*\.?\d+(?:e[+-]?\d+)?$/i.test(length) && Number.isFinite(Number(length)))
}

/** 依端點順序避讓線尾文字，限制在面板邊界內。放不下時均分空間。 */
export function spreadLabelCenters(centers: number[], low: number, high: number, spacing: number): number[] {
  if (!centers.length) return []
  const step = Math.min(spacing, (high - low) / Math.max(1, centers.length - 1))
  const ordered = centers.map((position, index) => ({ position, index })).sort((a, b) => a.position - b.position)
  const result: number[] = []
  let previous = low - step
  ordered.forEach(({ position, index }, i) => {
    previous = Math.min(high - (ordered.length - 1 - i) * step, Math.max(previous + step, position))
    result[index] = previous
  })
  return result
}
