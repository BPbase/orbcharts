import type { Encoding, Theme } from '../types'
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

/** 依名稱取色時需要的資料位置與名稱 */
export interface DatumColorTarget {
  index?: number
  seriesIndex?: number
  categoryIndex?: number
  datasetIndex?: number
  series?: string
  category?: string
  dataset?: string
}

/**
 * 依名稱與位置取 theme 的 data 色票，並套用 encoding.color.assign：
 * - 名稱有指定：色票索引取對應的色票（取餘數），色碼直接使用
 * - 名稱未指定：依位置取色，並略過已被指定的色票索引（沒有指定時等同 data[position % length]）
 */
export function resolveNamedColor (
  name: string | undefined,
  position: number,
  assign: Encoding['color']['assign'],
  theme: Theme
): string {
  const colorScheme = resolveColorScheme(theme.colorScheme)
  const dataColors = theme.colors[colorScheme].data
  const length = dataColors.length
  if (!length) {
    return ''
  }
  const assignMap = assign && assign !== 'auto' && typeof assign === 'object' ? assign : null
  if (assignMap && name !== undefined && Object.prototype.hasOwnProperty.call(assignMap, name)) {
    const assigned = assignMap[name]
    if (typeof assigned === 'number') {
      return dataColors[((assigned % length) + length) % length]
    }
    if (typeof assigned === 'string') {
      return assigned
    }
  }
  const safePosition = position >= 0 ? position : 0
  if (!assignMap) {
    return dataColors[safePosition % length]
  }
  const usedIndexes = new Set<number>()
  Object.values(assignMap).forEach(v => {
    if (typeof v === 'number') {
      usedIndexes.add(((v % length) + length) % length)
    }
  })
  const available: number[] = []
  for (let i = 0; i < length; i++) {
    if (!usedIndexes.has(i)) {
      available.push(i)
    }
  }
  return available.length
    ? dataColors[available[safePosition % available.length]]
    : dataColors[safePosition % length]
}

/**
 * 資料的顏色（各資料模型共用）：
 * - by 為 'index'、'value'：同 getColorByFrom（'value' 的顏色之後由 applyValueColors 依數值設定）
 * - by 為 'series'：依 series 名稱在 seriesColorKeys（整張圖共用的 series 顏色順序，見 resolveSeriesColorKeys）中的位置取色；
 *   沒有提供或找不到時依 seriesIndex
 * - by 為 'category'、'dataset'：依 categoryIndex、datasetIndex 取色
 * 'series'、'category'、'dataset' 皆套用 encoding.color.assign
 */
export function getDatumColor (
  encoding: Encoding,
  target: DatumColorTarget,
  theme: Theme,
  seriesColorKeys?: string[] | null
): string {
  const by = encoding.color.by
  if (by === 'series') {
    const keyIndex = seriesColorKeys && target.series !== undefined
      ? seriesColorKeys.indexOf(target.series)
      : -1
    const position = keyIndex >= 0 ? keyIndex : (target.seriesIndex ?? 0)
    return resolveNamedColor(target.series, position, encoding.color.assign, theme)
  }
  if (by === 'category') {
    return resolveNamedColor(target.category, target.categoryIndex ?? 0, encoding.color.assign, theme)
  }
  if (by === 'dataset') {
    return resolveNamedColor(target.dataset, target.datasetIndex ?? 0, encoding.color.assign, theme)
  }
  return getColorByFrom(by, target, theme)
}
