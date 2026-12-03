import type { Theme } from '../types'
import { resolveColorScheme } from './colorScale'

/**
 * 根據索引和主題計算對應的顏色
 * @param index 索引值
 * @param theme 主題設定
 * @returns 對應的顏色（hex 格式）
 */
export function getColorByIndex(index: number, theme: Theme): string {
  // 'auto' 依系統的深色模式設定判斷（與 Layer 的文字、軸等顏色一致）
  const colorScheme = resolveColorScheme(theme.colorScheme)

  const dataColors = theme.colors[colorScheme].data
  
  // 使用模運算來循環使用色票
  const colorIndex = index % dataColors.length
  return dataColors[colorIndex]
}

/**
 * 根據不同的 encoding.color.by 計算顏色
 * @param colorFrom 顏色來源類型
 * @param options 包含所有可能索引的選項物件
 * @param theme 主題設定
 * @returns 對應的顏色（hex 格式）
 */
export function getColorByFrom(
  // 'value' 的顏色由 applyValueColors 依數值另外設定，這裡先以索引 0 的顏色暫代
  colorFrom: 'index' | 'series' | 'category' | 'dataset' | 'value',
  options: {
    index?: number
    seriesIndex?: number
    categoryIndex?: number
    datasetIndex?: number
  },
  theme: Theme
): string {
  let targetIndex: number
  
  switch (colorFrom) {
    case 'index':
      targetIndex = options.index ?? 0
      break
    case 'series':
      targetIndex = options.seriesIndex ?? 0
      break
    case 'category':
      targetIndex = options.categoryIndex ?? 0
      break
    case 'dataset':
      targetIndex = options.datasetIndex ?? 0
      break
    default:
      targetIndex = 0
  }
  
  return getColorByIndex(targetIndex, theme)
}
