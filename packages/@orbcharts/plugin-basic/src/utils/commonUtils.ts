// 取得文字寬度
// 共用同一個 canvas context，避免每次量測都建立新的 canvas
let measureTextContext: CanvasRenderingContext2D | null = null
export function measureTextWidth (text: string, size: number = 10) {
  if (!measureTextContext) {
    measureTextContext = document.createElement("canvas").getContext("2d")
  }
  let width = measureTextContext?.measureText(text)?.width ?? 0
  return width * size / 10 // 以10為基準
}

// 取得最小及最大值 - 數字陣列
export function getMinMax (data: number[]): [number, number] {
  const defaultMinMax: [number, number] = [0, 0] // default
  if (!data.length) {
    return defaultMinMax
  }
  const minMax: [number, number] = data.reduce((prev, current) => {
    // [min, max]
    return [
      current < prev[0] ? current : prev[0],
      current > prev[1] ? current : prev[1]
    ]
  }, [data[0], data[0]])
  return minMax
}

export function toCurrency (num: number | null): string {
  if (num === null || Number.isNaN(num) == true) {
    return String(num || 0)
  }
  const parts = num.toString().split('.')
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return parts.join('.')
}
