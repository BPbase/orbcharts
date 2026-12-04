// 泡泡內單行文字的字體大小：OrbitBubble、RacingBubble 共用（svg 與 canvas 版用同一個結果，外觀一致）

/** 文字小於此大小（像素）時不顯示 */
export const MIN_BUBBLE_LABEL_FONT_SIZE = 6

// 量測文字寬度用的 canvas（第一次使用時才建立，避免模組載入時的副作用）
let measureContext: CanvasRenderingContext2D | null = null

function measureTextWidth (text: string, fontSize: number): number {
  if (!measureContext && typeof document !== 'undefined') {
    measureContext = document.createElement('canvas').getContext('2d')
  }
  if (!measureContext) return text.length * fontSize * 0.6
  measureContext.font = `${fontSize}px sans-serif`
  return measureContext.measureText(text).width
}

/** 單行文字放進泡泡的字體大小：寬度為直徑的 fillRate、高度不超過半徑；小於 6px 時為 0（不顯示） */
export function fitLabelFontSize (text: string, radius: number, fillRate: number): number {
  if (!text || radius <= 0) return 0
  const widthAt100 = measureTextWidth(text, 100)
  const byWidth = widthAt100 > 0 ? (2 * radius * fillRate) / widthAt100 * 100 : Infinity
  const size = Math.min(byWidth, radius * fillRate)
  return size >= MIN_BUBBLE_LABEL_FONT_SIZE ? size : 0
}
