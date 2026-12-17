import * as d3 from 'd3'
import { measureTextWidth } from './commonUtils'

// 'auto' 時最多嘗試的刻度數（同 d3 的預設值）
export const AUTO_MAX_TICK_COUNT = 10
// 相鄰刻度文字之間至少保留的間距（px）
const TICK_LABEL_GAP = 8
// CategoryAxis tickTextRotate 為 'auto' 時依序嘗試的角度
/** tickTextRotate 為 'auto' 時依序嘗試的角度（類別軸；時間類別共用） */
export const AUTO_ROTATE_CANDIDATES = [0, -45, -90]

// An angled last tick can push the endpoint title outwards. Switching to
// vertical ticks then frees that space again. Keep the steepest angle needed
// during this layout pass so the two fits cannot invalidate one another.
export function createTickRotationFit() {
  let angle = 0
  return (candidate: number) => {
    angle = Math.min(angle, candidate)
    return angle
  }
}

// -- null 相容（不建議使用，下一個 major 版本移除）--

const warnedNullKeys = new Set<string>()

/**
 * 參數值為 null 時視同 'auto'，並提示改用 'auto'（每個欄位只提示一次）
 * null 為舊版表示「自動」的寫法，保留相容至下一個 major 版本
 */
export function resolveDeprecatedNull<T> (value: T | null | undefined, from: string, columnName: string): T | 'auto' {
  if (value === null) {
    const key = `${from}.${columnName}`
    if (!warnedNullKeys.has(key)) {
      warnedNullKeys.add(key)
      console.warn(`[OrbCharts warning] '${columnName}': null is deprecated, please use 'auto' instead (null will be removed in the next major version).

----> find in '${from}'`)
    }
    return 'auto'
  }
  return value as T
}

const warnedZeroKeys = new Set<string>()

/**
 * 參數值為 0 時視同 'auto'，並提示改用 'auto'（每個欄位只提示一次）
 * 0 為舊版表示「自動」的寫法（如 GridPlot 的 barWidth），保留相容至下一個 major 版本
 */
export function resolveDeprecatedZero (value: number | 'auto', from: string, columnName: string): number | 'auto' {
  if (value === 0) {
    const key = `${from}.${columnName}`
    if (!warnedZeroKeys.has(key)) {
      warnedZeroKeys.add(key)
      console.warn(`[OrbCharts warning] '${columnName}': 0 as "auto" is deprecated, please use 'auto' instead (0 will be treated as a width of 0 in the next major version).

----> find in '${from}'`)
    }
    return 'auto'
  }
  return value
}

// -- 刻度文字沿軸方向的佔用長度 --

/**
 * 刻度文字沿軸方向需要的長度（含間距）
 * - 直立的軸（左右）：文字上下排列，需要旋轉後的高度
 * - 水平的軸（上下）：未旋轉時需要文字寬度；旋轉後相鄰文字平行排列，只需要讓兩行文字不相交，
 *   沿軸方向的間距為 字高 / |sinθ|（不會超過旋轉後的外接寬度）
 */
export function tickLabelFootprint ({ texts, fontSizePx, rotate, isVerticalAxis }: {
  texts: string[]
  fontSizePx: number
  rotate: number
  isVerticalAxis: boolean
}): number {
  const radian = (rotate ?? 0) * Math.PI / 180
  const sin = Number(Math.abs(Math.sin(radian)).toFixed(6))
  const cos = Number(Math.abs(Math.cos(radian)).toFixed(6))

  const size = texts.reduce((max, text) => {
    const lines = String(text ?? '').split('\n')
    const height = lines.length * fontSizePx
    let footprint: number
    if (isVerticalAxis) {
      const width = sin > 0
        ? lines.reduce((w, line) => Math.max(w, measureTextWidth(line, fontSizePx)), 0)
        : 0
      footprint = width * sin + height * cos
    } else if (sin === 0) {
      footprint = lines.reduce((w, line) => Math.max(w, measureTextWidth(line, fontSizePx)), 0)
    } else {
      const width = lines.reduce((w, line) => Math.max(w, measureTextWidth(line, fontSizePx)), 0)
      footprint = Math.min(height / sin, width * cos + height * sin)
    }
    return Math.max(max, footprint)
  }, 0)

  return size + TICK_LABEL_GAP
}

// -- 數值軸 --

/**
 * 數值軸的刻度值
 * - number：依指定數量（同 d3 scale.ticks(n)）
 * - 'auto'：從 AUTO_MAX_TICK_COUNT 開始逐步減少，直到相鄰刻度文字不重疊
 * 刻度值一律為 d3 的 nice ticks（如 0、50、100）
 */
export function resolveValueTickValues ({ domain, ticks, axisLength, format, fontSizePx, rotate, isVerticalAxis }: {
  domain: [number, number] | number[]
  ticks: number | 'auto'
  axisLength: number
  format: (value: number) => string
  fontSizePx: number
  rotate: number
  isVerticalAxis: boolean
}): number[] {
  const scale = d3.scaleLinear().domain(domain)
  if (typeof ticks === 'number') {
    return scale.ticks(ticks)
  }
  const domainSpan = Math.abs(domain[domain.length - 1] - domain[0]) || 1
  let values: number[] = scale.ticks(AUTO_MAX_TICK_COUNT)
  for (let count = AUTO_MAX_TICK_COUNT; count >= 1; count--) {
    values = scale.ticks(count)
    if (values.length <= 1) {
      return values
    }
    const spacing = Math.abs(values[1] - values[0]) / domainSpan * axisLength
    const footprint = tickLabelFootprint({
      texts: values.map(format),
      fontSizePx,
      rotate,
      isVerticalAxis
    })
    if (footprint <= spacing) {
      return values
    }
  }
  return values
}

// -- 類別軸 --

/**
 * 類別軸要顯示的刻度（類別索引）與實際的旋轉角度
 * - ticks 'all'：顯示可視範圍內所有類別；number：同 d3 scale.ticks(n)；'auto'：放不下時每隔 k 個顯示一個
 * - tickTextRotate 'auto'：
 *   - ticks 為 'auto' 時以「不旋轉 + 減少數量」處理，視為 0
 *   - 其他情況依序嘗試 0° → -45° → -90°，取第一個放得下的角度；直立的軸（左右）旋轉無助於避免重疊，視為 0
 */
export function resolveCategoryTicks ({ ticks, rotate, scaleDomain, labelTexts, axisLength, fontSizePx, isVerticalAxis }: {
  ticks: number | 'auto' | 'all'
  rotate: number | 'auto'
  scaleDomain: [number, number] | number[] // 含 scalePadding 的索引範圍
  labelTexts: string[] // 所有類別的刻度文字（依索引）
  axisLength: number
  fontSizePx: number
  isVerticalAxis: boolean
}): { tickValues: number[], rotate: number } {
  const domainMin = scaleDomain[0]
  const domainMax = scaleDomain[scaleDomain.length - 1]
  const domainSpan = Math.abs(domainMax - domainMin) || 1
  const categorySpacing = axisLength / domainSpan

  const visibleIndexes: number[] = []
  for (let i = Math.max(0, Math.ceil(domainMin)); i <= Math.min(labelTexts.length - 1, Math.floor(domainMax)); i++) {
    visibleIndexes.push(i)
  }

  const footprintOf = (indexes: number[], angle: number) => tickLabelFootprint({
    texts: indexes.map(i => labelTexts[i] ?? ''),
    fontSizePx,
    rotate: angle,
    isVerticalAxis
  })

  // ticks 'auto'：不旋轉（或使用指定角度），減少數量直到不重疊
  if (ticks === 'auto') {
    const angle = typeof rotate === 'number' ? rotate : 0
    const footprint = footprintOf(visibleIndexes, angle)
    const step = Math.max(1, Math.ceil(footprint / categorySpacing))
    return {
      tickValues: visibleIndexes.filter((_, i) => i % step === 0),
      rotate: angle
    }
  }

  const tickValues = ticks === 'all'
    ? visibleIndexes
    : d3.scaleLinear()
        .domain([domainMin, domainMax])
        .ticks(Math.min(ticks, visibleIndexes.length))
        .filter(v => Number.isInteger(v) && v >= 0 && v < labelTexts.length)

  if (typeof rotate === 'number') {
    return { tickValues, rotate }
  }
  if (isVerticalAxis || tickValues.length <= 1) {
    return { tickValues, rotate: 0 }
  }

  // 顯示中的相鄰刻度最小間距
  const minIndexGap = tickValues.reduce((min, v, i) => i === 0 ? min : Math.min(min, v - tickValues[i - 1]), Infinity)
  const spacing = minIndexGap * categorySpacing
  const angle = AUTO_ROTATE_CANDIDATES.find(candidate => footprintOf(tickValues, candidate) <= spacing)
    ?? AUTO_ROTATE_CANDIDATES[AUTO_ROTATE_CANDIDATES.length - 1]
  return { tickValues, rotate: angle }
}
