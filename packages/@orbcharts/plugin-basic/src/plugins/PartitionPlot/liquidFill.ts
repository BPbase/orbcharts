// LiquidFill（水球圖）的幾何計算：svg 與 canvas 版共用（canvas 以 Path2D 讀取同一個路徑字串）

/** 水位比例：顯示中的正數總和 / targetValue（同 ProgressRing）；超出 0–1 時填滿或清空，但標籤顯示實際比例 */
export function calcLiquidRatio (values: (number | null)[], targetValue: number): number {
  const total = values.reduce<number>((sum, value) => sum + Math.max(0, value ?? 0), 0)
  return targetValue > 0 ? total / targetValue : 0
}

export interface LiquidWaveOptions {
  /** 液體圓的半徑 */
  radius: number
  /** 水位（0 為空、1 為滿） */
  level: number
  /** 波高（像素）；水位為 0 或 1 時不顯示波浪 */
  amplitude: number
  /** 圓的直徑內有幾個完整的波 */
  waveCount: number
  /** 波浪的水平位移（0–1，1 為一個波長） */
  phase: number
  /** 每個波長的取樣點數 */
  samples?: number
}

/**
 * 波浪的封閉路徑（以圓心為原點，y 往下為正）：上緣為正弦波，下緣為圓的底部，左右各多畫一個波長，
 * 使用時以半徑為 radius 的圓裁切
 */
export function liquidWavePath ({ radius, level, amplitude, waveCount, phase, samples = 24 }: LiquidWaveOptions): string {
  const clampedLevel = Math.max(0, Math.min(1, level))
  if (radius <= 0 || clampedLevel <= 0) {
    return ''
  }
  const waterY = radius - 2 * radius * clampedLevel
  const amp = clampedLevel >= 1 ? 0 : Math.max(0, amplitude)
  const wavelength = (2 * radius) / Math.max(waveCount, 0.1)
  const startX = -radius - wavelength
  const endX = radius + wavelength
  const shift = (phase % 1) * wavelength
  const step = wavelength / samples
  const points: string[] = []
  for (let x = startX; x <= endX + 1e-9; x += step) {
    const y = waterY + amp * Math.sin(((x + shift) / wavelength) * 2 * Math.PI)
    points.push(`${round(x)},${round(y)}`)
  }
  const bottom = radius + amp + 1
  return `M${points.join('L')}L${round(endX)},${round(bottom)}L${round(startX)},${round(bottom)}Z`
}

function round (value: number) {
  return Math.round(value * 100) / 100
}

/** 圓的路徑（以圓心為原點），用於裁切 */
export function circlePath (radius: number): string {
  if (radius <= 0) return ''
  return `M${-radius},0A${radius},${radius} 0 1,0 ${radius},0A${radius},${radius} 0 1,0 ${-radius},0Z`
}

/** 補間水位：由 from 到 to，t 為 0–1 */
export function interpolateLevel (from: number, to: number, t: number): number {
  return from + (to - from) * Math.max(0, Math.min(1, t))
}
