import type { AxisPosition, Padding } from '../types/PluginParams'
import { measureTextWidth } from './commonUtils'

// 軸刻度線的預設長度（與 BaseValueAxis / BaseCategoryAxis 的 defaultTickSize 一致）
const DEFAULT_TICK_SIZE = 6

export const ZERO_PADDING: Padding = { top: 0, right: 0, bottom: 0, left: 0 }

export function isSamePadding (a: Padding, b: Padding) {
  return a.top === b.top && a.right === b.right && a.bottom === b.bottom && a.left === b.left
}

// 各邊取最大值
export function maxPadding (paddings: Padding[]): Padding {
  return paddings.reduce((prev, current) => ({
    top: Math.max(prev.top, current.top),
    right: Math.max(prev.right, current.right),
    bottom: Math.max(prev.bottom, current.bottom),
    left: Math.max(prev.left, current.left),
  }), ZERO_PADDING)
}

/**
 * 計算刻度文字在「垂直於軸線方向」所佔的厚度（px）
 * 文字以 \n 分行；旋轉後以外接矩形計算：
 * - 軸在上下：佔用高度 = |w·sinθ| + |h·cosθ|
 * - 軸在左右：佔用寬度 = |w·cosθ| + |h·sinθ|
 */
export function axisTickTextThickness ({ texts, fontSizePx, rotate, position }: {
  texts: string[]
  fontSizePx: number
  rotate: number
  position: AxisPosition
}): number {
  const radian = (rotate ?? 0) * Math.PI / 180
  const sin = Math.abs(Math.sin(radian))
  const cos = Math.abs(Math.cos(radian))
  const isVerticalAxis = position === 'left' || position === 'right'

  return texts.reduce((max, text) => {
    const lines = String(text ?? '').split('\n')
    const width = lines.reduce((w, line) => Math.max(w, measureTextWidth(line, fontSizePx)), 0)
    const height = lines.length * fontSizePx
    const thickness = isVerticalAxis
      ? width * cos + height * sin
      : width * sin + height * cos
    return Math.max(max, thickness)
  }, 0)
}

/**
 * 軸（刻度線 + 刻度文字）在其所在那一邊需要的留白
 * 目前只計算刻度，不含軸標題（label）
 */
export function axisRequiredPadding ({ position, texts, fontSizePx, rotate, tickPadding }: {
  position: AxisPosition
  texts: string[]
  fontSizePx: number
  rotate: number
  tickPadding: number
}): Padding {
  const thickness = texts.length
    ? Math.ceil(DEFAULT_TICK_SIZE + tickPadding + axisTickTextThickness({ texts, fontSizePx, rotate, position }))
    : 0
  return {
    ...ZERO_PADDING,
    [position]: thickness
  }
}
