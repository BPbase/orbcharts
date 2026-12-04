import { deviation, quantileSorted } from 'd3'

export interface DensityPoint {
  x: number
  density: number
}

export type DensityKernel = 'gaussian' | 'epanechnikov'

const INV_SQRT_2PI = 1 / Math.sqrt(2 * Math.PI)

/** 高斯核函式 */
export function gaussianKernel (u: number): number {
  return INV_SQRT_2PI * Math.exp(-0.5 * u * u)
}

/** Epanechnikov 核函式（有限支撐 [-1, 1]） */
export function epanechnikovKernel (u: number): number {
  return Math.abs(u) <= 1 ? 0.75 * (1 - u * u) : 0
}

/**
 * Silverman 經驗法則計算核密度頻寬：
 * h = 0.9 * min(std, IQR / 1.34) * n^(-1/5)
 * 當 IQR 或標準差為 0（常數或單一樣本）時提供穩定的正數退回值。
 */
export function silvermanBandwidth (values: readonly number[], fallbackSpan = 1): number {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b)
  const n = sorted.length
  const safeSpan = Number.isFinite(fallbackSpan) && fallbackSpan > 0 ? fallbackSpan : 1
  if (n < 2) {
    return Math.max(1e-6, safeSpan * 0.1)
  }
  const std = deviation(sorted) ?? 0
  const q1 = quantileSorted(sorted, 0.25) ?? sorted[0]
  const q3 = quantileSorted(sorted, 0.75) ?? sorted[n - 1]
  const iqrScale = (q3 - q1) / 1.34
  const spread = std > 0 && iqrScale > 0
    ? Math.min(std, iqrScale)
    : (std > 0 ? std : iqrScale)
  if (spread <= 0) {
    return Math.max(1e-6, safeSpan * 0.08)
  }
  return Math.max(1e-6, 0.9 * spread * Math.pow(n, -0.2))
}

/** 產生均勻分布於 [domain[0], domain[1]] 的取樣格點 */
export function createDensityThresholds (domain: [number, number], steps = 64): number[] {
  const count = Math.max(4, Math.round(steps))
  const [d0, d1] = domain
  if (!Number.isFinite(d0) || !Number.isFinite(d1)) return []
  const span = d1 - d0
  if (span <= 0) return [d0]
  const out: number[] = []
  for (let i = 0; i < count; i++) {
    out.push(d0 + (span * i) / (count - 1))
  }
  return out
}

/**
 * 核密度估計（Kernel Density Estimation）：
 * f̂(x) = (1 / (n * h)) * Σ K((x - x_i) / h)
 */
export function kernelDensityEstimate (
  values: readonly number[],
  thresholds: readonly number[],
  bandwidth: number | 'auto' = 'auto',
  kernel: DensityKernel = 'gaussian'
): DensityPoint[] {
  const finite = values.filter(Number.isFinite)
  if (!finite.length || !thresholds.length) return []

  const span = thresholds.length >= 2
    ? Math.abs(thresholds[thresholds.length - 1] - thresholds[0])
    : 1
  const h = bandwidth === 'auto'
    ? silvermanBandwidth(finite, span)
    : Math.max(1e-6, bandwidth)
  const kFn = kernel === 'epanechnikov' ? epanechnikovKernel : gaussianKernel
  const scale = 1 / (finite.length * h)

  return thresholds.map(x => {
    let sum = 0
    for (let i = 0; i < finite.length; i++) {
      sum += kFn((x - finite[i]) / h)
    }
    return { x, density: sum * scale }
  })
}

/** 計算小提琴圖上下對稱封閉 SVG 路徑（相對群組中心 y = 0） */
export function buildViolinPath (
  points: readonly DensityPoint[],
  xScale: (value: number) => number,
  maxDensity: number,
  maxHalfHeight: number
): string {
  if (points.length < 2 || maxDensity <= 0 || maxHalfHeight <= 0) return ''
  const upper: string[] = []
  const lower: string[] = []
  for (let i = 0; i < points.length; i++) {
    const px = xScale(points[i].x)
    const half = (points[i].density / maxDensity) * maxHalfHeight
    upper.push(`${i === 0 ? 'M' : 'L'}${px.toFixed(2)},${(-half).toFixed(2)}`)
    lower.push(`L${px.toFixed(2)},${half.toFixed(2)}`)
  }
  lower.reverse()
  return `${upper.join(' ')} ${lower.join(' ')} Z`
}

/** 計算山脊圖封閉 SVG 路徑（相對基線 y = 0，向上隆起為負值） */
export function buildRidgelinePath (
  points: readonly DensityPoint[],
  xScale: (value: number) => number,
  maxDensity: number,
  peakHeight: number
): string {
  if (points.length < 2 || maxDensity <= 0 || peakHeight <= 0) return ''
  const firstX = xScale(points[0].x).toFixed(2)
  const lastX = xScale(points[points.length - 1].x).toFixed(2)
  const curve: string[] = [`M${firstX},0`]
  for (let i = 0; i < points.length; i++) {
    const px = xScale(points[i].x)
    const py = -(points[i].density / maxDensity) * peakHeight
    curve.push(`L${px.toFixed(2)},${py.toFixed(2)}`)
  }
  curve.push(`L${lastX},0 Z`)
  return curve.join(' ')
}
