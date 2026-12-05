// 長條類 Layer（Bar、DivergingBar、TriangleBar、StackedBar）共用的寬度與間距計算，svg 與 canvas 版共用
// 計算在縮放前的座標進行（類別軸的縮放與 scalePadding 會把整個圖形群組依比例縮放），比例不受影響

/** barGroupPadding 為 'auto' 時，群組間距佔類別寬度的比例 */
export const AUTO_BAR_GROUP_PADDING_RATIO = 0.3
/** barGroupPadding 為 'auto' 時，長條間距（barPadding）最多佔每根長條可用寬度的比例 */
export const AUTO_BAR_PADDING_RATIO = 0.2
/** 長條的最小寬度 */
export const MIN_BAR_WIDTH = 1

/** barGroupPadding 為 'auto' 時各 Layer 的間距上限（沿用改為 'auto' 之前的預設值，類別夠寬時外觀不變） */
export const AUTO_BAR_GROUP_PADDING_MAX = {
  bar: 40,
  triangleBar: 20,
  stackedBar: 10
} as const

/** 每個類別的寬度（縮放前的座標：類別索引 0 ~ n-1 對應整個軸長） */
export function calcCategoryWidth (axisWidth: number, groupAmount: number): number {
  return groupAmount > 1 // 等於 1 時會算出 Infinity
    ? axisWidth / (groupAmount - 1)
    : axisWidth
}

/**
 * 實際使用的群組間距：
 * - number：固定像素
 * - 'auto'：類別寬度的 30%，但不超過該 Layer 的上限（類別多時間距與長條同步縮小）
 */
export function resolveBarGroupPadding (barGroupPadding: number | 'auto', categoryWidth: number, maxGroupPadding: number): number {
  return barGroupPadding === 'auto'
    ? Math.min(maxGroupPadding, categoryWidth * AUTO_BAR_GROUP_PADDING_RATIO)
    : barGroupPadding
}

/**
 * barWidth 為 'auto' 時的長條寬度
 * - barGroupPadding 為 number：(類別寬度 - 群組間距) / 長條數 - barPadding（同 4.x 既有的計算）
 * - barGroupPadding 為 'auto'：群組間距見 resolveBarGroupPadding；barPadding 不超過每根長條可用寬度的 20%
 * 結果不小於 1px
 */
export function calcAutoBarWidth ({ axisWidth, groupAmount, barAmountOfGroup = 1, barPadding = 0, barGroupPadding, maxGroupPadding }: {
  axisWidth: number
  groupAmount: number
  barAmountOfGroup?: number
  barPadding?: number
  barGroupPadding: number | 'auto'
  maxGroupPadding: number
}): number {
  return calcBarWidthByCategoryWidth({
    categoryWidth: calcCategoryWidth(axisWidth, groupAmount),
    barAmountOfGroup,
    barPadding,
    barGroupPadding,
    maxGroupPadding
  })
}

/** 已知類別寬度（像素）時的長條寬度，規則同 calcAutoBarWidth */
export function calcBarWidthByCategoryWidth ({ categoryWidth, barAmountOfGroup = 1, barPadding = 0, barGroupPadding, maxGroupPadding }: {
  categoryWidth: number
  barAmountOfGroup?: number
  barPadding?: number
  barGroupPadding: number | 'auto'
  maxGroupPadding: number
}): number {
  const groupPadding = resolveBarGroupPadding(barGroupPadding, categoryWidth, maxGroupPadding)
  const slot = (categoryWidth - groupPadding) / Math.max(1, barAmountOfGroup)
  const padding = barGroupPadding === 'auto'
    ? Math.min(barPadding, slot * AUTO_BAR_PADDING_RATIO)
    : barPadding
  const width = slot - padding
  return width > MIN_BAR_WIDTH ? width : MIN_BAR_WIDTH
}

/**
 * 群組內長條之間實際使用的間距（用於排列同一群組的長條）
 * barWidth 與 barGroupPadding 都是 'auto' 時，與 calcAutoBarWidth 一致：barPadding 不超過長條寬度的 1/4
 * （等同不超過每根長條可用寬度的 20%）
 */
export function resolveBarPadding ({ barPadding, barWidthParam, barGroupPadding, barWidth }: {
  barPadding: number
  barWidthParam: number | 'auto'
  barGroupPadding: number | 'auto'
  barWidth: number
}): number {
  const isAutoWidth = barWidthParam === 'auto' || barWidthParam === 0 // 0 為舊版的 'auto' 寫法
  if (isAutoWidth && barGroupPadding === 'auto') {
    return Math.min(barPadding, barWidth * AUTO_BAR_PADDING_RATIO / (1 - AUTO_BAR_PADDING_RATIO))
  }
  return barPadding
}

/**
 * 並排長條使用的 series 名稱：只保留有顯示中資料的 series（依 seriesLabels 的順序）
 * 以 visibleFilter 隱藏整個 series 時（例如 encoding.value.fold 搭配兩個 GridPlot 各顯示一個數值），
 * 隱藏的 series 不佔並排的位置，長條置中於類別；長條寬度也依顯示中的 series 數量計算，兩者一致
 */
export function getVisibleSeriesLabels (seriesLabels: string[], visibleData: { series: string }[][]): string[] {
  const visibleSet = new Set<string>()
  visibleData.forEach(series => {
    if (series.length) {
      visibleSet.add(series[0].series)
    }
  })
  return seriesLabels.filter(label => visibleSet.has(label))
}
