import * as d3 from 'd3'
import type { ComputedDatumGrid } from '../../types/ComputedData'
import type { RankPlotRankLineParams } from './types'
import { getD3Curve } from '../../utils/d3Registry'

/**
 * RankPlot 共用排名與凹凸圖版面計算（純函式，供 SVG / Canvas 與單元測試共用）
 */

export interface RankLinePoint {
  id: string
  x: number
  y: number
  rank: number
  categoryIndex: number
  datum: ComputedDatumGrid
}

export interface RankLineSeriesDatum {
  series: string
  color: string
  segments: RankLinePoint[][]
}

/** 產生 (series, categoryIndex) 對應的唯一鍵值 */
export function makeCategoryRankKey (series: string, categoryIndex: number): string {
  return `${series}\u0000${categoryIndex}`
}

/** 計算第 rank 列（0-based）的垂直中心像素位置，與 d3.scalePoint(..., padding: 0.5) 完全一致 */
export function getRankSlotY (rank: number, itemHeight: number): number {
  return (rank + 0.5) * itemHeight
}

/**
 * 依每個類別（categoryIndex）各自的數值由大到小計算 0-based 排名（0 為第 1 名）。
 * - 忽略 value 為 null / undefined / NaN 的資料點。
 * - 同分時依 rankedSeriesData 的既有順序（顯示範圍內總和由高至低）決定先後，確保排序穩定可重現。
 */
export function computeCategoryRankMap (
  rankedSeriesData: ComputedDatumGrid[][]
): Map<string, number> {
  const seriesOrderMap = new Map<string, number>()
  const byCategory = new Map<number, { datum: ComputedDatumGrid, seriesOrder: number }[]>()

  rankedSeriesData.forEach((seriesArr, orderIdx) => {
    const seriesName = seriesArr[0]?.series
    if (seriesName !== undefined && !seriesOrderMap.has(seriesName)) {
      seriesOrderMap.set(seriesName, orderIdx)
    }
    for (const datum of seriesArr) {
      if (datum.value === null || datum.value === undefined || Number.isNaN(datum.value)) {
        continue
      }
      if (!byCategory.has(datum.categoryIndex)) {
        byCategory.set(datum.categoryIndex, [])
      }
      byCategory.get(datum.categoryIndex)!.push({
        datum,
        seriesOrder: seriesOrderMap.get(datum.series) ?? orderIdx
      })
    }
  })

  const rankMap = new Map<string, number>()
  for (const entries of byCategory.values()) {
    entries.sort((a, b) => {
      const diff = (b.datum.value ?? 0) - (a.datum.value ?? 0)
      if (diff !== 0) return diff
      return a.seriesOrder - b.seriesOrder
    })
    entries.forEach((entry, rank) => {
      rankMap.set(makeCategoryRankKey(entry.datum.series, entry.datum.categoryIndex), rank)
    })
  }

  return rankMap
}

/**
 * 計算每個 series 的排名連線分段資料：
 * - rankMode === 'category'：每個類別依當期排名決定 Y（凹凸圖）
 * - rankMode === 'total'：每個 series 固定於其總和排名列（水平連線）
 * - 遇到缺值、null 或（!showZeroValue 時）value === 0 會自動分段
 */
export function computeRankLineSeries ({
  rankedSeriesData,
  rankMode,
  categoryRankMap,
  rankingScale,
  rankingItemHeight,
  ordinalScale,
  showZeroValue
}: {
  rankedSeriesData: ComputedDatumGrid[][]
  rankMode: 'total' | 'category'
  categoryRankMap: Map<string, number>
  rankingScale: d3.ScalePoint<string> | undefined
  rankingItemHeight: number
  ordinalScale: d3.ScaleLinear<number, number>
  showZeroValue: boolean
}): RankLineSeriesDatum[] {
  const result: RankLineSeriesDatum[] = []

  rankedSeriesData.forEach((seriesArr, seriesRank) => {
    const first = seriesArr[0]
    if (!first) return

    const sorted = [...seriesArr].sort((a, b) => a.categoryIndex - b.categoryIndex)
    const segments: RankLinePoint[][] = []
    let currentSegment: RankLinePoint[] = []

    const flush = () => {
      if (currentSegment.length > 0) {
        segments.push(currentSegment)
        currentSegment = []
      }
    }

    let prevCategoryIndex: number | null = null

    for (const datum of sorted) {
      const hasValue = datum.value !== null && datum.value !== undefined && !Number.isNaN(datum.value)
      const isValid = hasValue && (showZeroValue || datum.value !== 0)

      if (!isValid) {
        flush()
        prevCategoryIndex = null
        continue
      }

      // 類別索引跳號（中間缺資料）時分段，避免跨過空檔硬連
      if (prevCategoryIndex !== null && datum.categoryIndex - prevCategoryIndex > 1) {
        flush()
      }

      let rank: number
      let y: number
      if (rankMode === 'category') {
        const catRank = categoryRankMap.get(makeCategoryRankKey(datum.series, datum.categoryIndex))
        if (catRank === undefined) {
          flush()
          prevCategoryIndex = null
          continue
        }
        rank = catRank
        y = getRankSlotY(rank, rankingItemHeight)
      } else {
        rank = seriesRank
        y = rankingScale ? (rankingScale(first.series) ?? getRankSlotY(rank, rankingItemHeight)) : getRankSlotY(rank, rankingItemHeight)
      }

      currentSegment.push({
        id: datum.id,
        x: ordinalScale(datum.categoryIndex),
        y,
        rank,
        categoryIndex: datum.categoryIndex,
        datum
      })
      prevCategoryIndex = datum.categoryIndex
    }

    flush()

    if (segments.length > 0) {
      result.push({
        series: first.series,
        color: first.color,
        segments
      })
    }
  })

  return result
}

/** 建立 RankLine 使用的 d3.line 路徑產生器（SVG 與 Canvas 共用） */
export function createRankLineGenerator (
  lineCurve: RankPlotRankLineParams['lineCurve'] = 'curveBumpX'
): d3.Line<RankLinePoint> {
  return d3.line<RankLinePoint>()
    .x(d => d.x)
    .y(d => d.y)
    .curve(getD3Curve(lineCurve))
}

/** 依滑鼠 X 座標找出一條線段上最接近的資料點（供 hover / click 決定 Tooltip 目標） */
export function findNearestRankLinePoint (
  points: RankLinePoint[],
  localX: number
): RankLinePoint | null {
  if (!points.length) return null
  let best = points[0]
  let bestDist = Math.abs(best.x - localX)
  for (let i = 1; i < points.length; i++) {
    const dist = Math.abs(points[i].x - localX)
    if (dist < bestDist) {
      bestDist = dist
      best = points[i]
    }
  }
  return best
}
