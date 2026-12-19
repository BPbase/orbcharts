/**
 * 單行文字截斷（SVG 與 Canvas 共用）：超出 maxWidth 時於尾端補上「…」
 */
export function truncateLabel (
  text: string,
  maxWidth: number,
  measure: (str: string) => number
): string {
  if (maxWidth <= 0 || !text) return ''
  if (measure(text) <= maxWidth) return text
  const ellipsis = '…'
  const ellipsisWidth = measure(ellipsis)
  if (ellipsisWidth > maxWidth) return ''

  let low = 0
  let high = text.length
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if (measure(text.slice(0, mid)) + ellipsisWidth <= maxWidth) {
      low = mid
    } else {
      high = mid - 1
    }
  }
  return low > 0 ? text.slice(0, low) + ellipsis : ''
}
