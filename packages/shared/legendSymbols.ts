// Plot 宣告圖形的角色。可變樣式由 Legend 讀取同一份 PluginInfo.params，
// 不把顏色、版面、hover 或 renderer 的暫時狀態寫回 shared。
export type LegendMark = 'rect' | 'circle' | 'hollowCircle' | 'triangle' | 'line' | 'area' |
  'point' | 'lineCircle' | 'racingLine' | 'radar' | 'indicator' | 'trend' | 'hull' | 'contour' | 'node'

type Publish = (patch: Record<string, unknown>) => void

export function legendLayers<K extends string>(legendSymbols: Record<K, LegendMark>) {
  // updateShared 採淺合併，逐層使用獨立的 key，擴充套件可直接加入圖形。
  const patch = Object.fromEntries(Object.entries(legendSymbols).map(([name, mark]) => ['legendSymbol:' + name, mark]))
  return {
    dataLayers: Object.keys(legendSymbols) as K[],
    publish: (updateShared: Publish) => updateShared(patch)
  }
}

interface Row { series: string; category: string; visible?: boolean }

// 使用 Plot 已篩選的資料，不在 Legend 以另一種資料模型再次呼叫 visibleFilter。
// 沒有排除任何資料時不必為每個 Plot 複製整份類別清單。
export function reportLegendKeys(updateShared: Publish, rows: readonly Row[], filtered = false) {
  if (!filtered && !rows.some(row => row.visible === false)) {
    updateShared({ legendKeys: undefined })
    return
  }
  const series = new Set<string>()
  const category = new Set<string>()
  for (const row of rows) {
    if (row.visible === false) continue
    series.add(row.series)
    category.add(row.category)
  }
  updateShared({ legendKeys: { series: [...series], category: [...category] } })
}

export function reportLegendGroups(updateShared: Publish, groups: readonly Row[][]) {
  if (!groups.some(rows => rows.some(row => row.visible === false))) {
    updateShared({ legendKeys: undefined })
    return
  }
  reportLegendKeys(updateShared, groups.flat(), true)
}
