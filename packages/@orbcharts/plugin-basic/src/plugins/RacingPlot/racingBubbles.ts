// RacingBubble（競賽泡泡）的計算：每一幀的泡泡資料與半徑比例尺
// 與繪製無關的純函式，svg 與 canvas 版共用

export interface RacingBubbleSource {
  series: string
  value: number | null
  visible?: boolean
}

/** 泡泡面積總和（在加總最大的那一幀）占繪圖區內切圓面積的比例 */
export const RACING_BUBBLE_AREA_RATIO = 0.4

function positiveValue (datum: RacingBubbleSource | undefined): number {
  if (!datum || datum.visible === false || datum.value == null || !Number.isFinite(datum.value)) return 0
  return Math.max(0, datum.value)
}

/**
 * 半徑比例尺：面積依數值，以所有幀中加總最大的那一幀為準（該幀的泡泡面積總和為內切圓面積的 areaRatio），
 * 因此數值成長時泡泡逐幀變大。data 為 [series][frame]
 */
export function calcRacingBubbleRadiusScale<T extends RacingBubbleSource> (
  data: T[][],
  outerRadius: number,
  areaRatio = RACING_BUBBLE_AREA_RATIO
): (value: number | null) => number {
  const frameCount = data.reduce((max, series) => Math.max(max, series.length), 0)
  let maxTotal = 0
  for (let frame = 0; frame < frameCount; frame++) {
    const total = data.reduce((sum, series) => sum + positiveValue(series[frame]), 0)
    maxTotal = Math.max(maxTotal, total)
  }
  return (value: number | null) => {
    if (maxTotal <= 0 || value == null || !Number.isFinite(value) || value <= 0) return 0
    return outerRadius * Math.sqrt(areaRatio * value / maxTotal)
  }
}

/** 某一幀的泡泡：每個 series 一個（以 series 名稱為 id，跨幀保留），只取顯示中且有正值的資料 */
export function calcFrameBubbles<T extends RacingBubbleSource> (data: T[][], frameIndex: number): { id: string, datum: T }[] {
  const result: { id: string, datum: T }[] = []
  data.forEach(series => {
    const datum = series[frameIndex]
    if (datum && positiveValue(datum) > 0) {
      result.push({ id: datum.series, datum })
    }
  })
  return result
}
