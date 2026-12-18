import type { RawData, RawDataColumn, Encoding, ModelDataMultivariate, ModelDatumMultivariate, Theme } from '../types'
import { applyValueColors } from '../utils/colorScale'
import { sortNamesBySpecifiedOrder } from '../utils/commonUtils'
import { getDatumColor } from '../utils/colorUtils'
import { forEachDataset, resolveGroupKey, resolveSeriesColorKeys } from '../utils/encodingUtils'
import type { SeriesColorKeys } from '../utils/encodingUtils'
import { applyCategoryTime, isTimeCategory, parseTimeValue, sortNamesByTime } from '../utils/time'

/**
 * seriesColorKeys：整張圖共用的 series 顏色順序（見 resolveSeriesColorKeys），由 createChart 傳入；未提供時自行計算
 */
export const createMultivariateData = (rawData: RawData, encoding: Encoding, theme: Theme, seriesColorKeys?: SeriesColorKeys): ModelDataMultivariate[] => {
  // encoding.color.by 為 'series' 時依 series 名稱在整張圖的顏色順序中的位置取色（使用 fold 時 multivariate 的 series 接在 fold 的名稱之後）
  const colorKeys = encoding.color.by === 'series'
    ? (seriesColorKeys ?? resolveSeriesColorKeys(rawData, encoding))
    : null

  const result: ModelDataMultivariate[] = []
  forEachDataset(rawData, encoding, (data, datasetName, datasetIndex) => {
    // 依據 series 欄位將資料分組
    const seriesMap = new Map<string, RawDataColumn[]>()
    data.forEach((d) => {
      const seriesKey = resolveGroupKey(d, encoding.series, '')
      if (!seriesMap.has(seriesKey)) {
        seriesMap.set(seriesKey, [])
      }
      seriesMap.get(seriesKey)!.push(d)
    })

    // 建立排序後的系列名稱陣列
    let sortedSeriesNames: string[] = Array.from(seriesMap.keys())
    if (Array.isArray(encoding.series.sort)) {
      sortedSeriesNames = sortNamesBySpecifiedOrder(encoding.series.sort as string[], sortedSeriesNames)
    } else if (encoding.series.sort === 'original') {
      // original 排序：依照原始資料中 series 名稱出現的順序
      const seriesOrder: string[] = []
      const seriesOrderSeen = new Set<string>()
      data.forEach((d) => {
        const seriesKey = resolveGroupKey(d, encoding.series, '')
        if (!seriesOrderSeen.has(seriesKey)) {
          seriesOrderSeen.add(seriesKey)
          seriesOrder.push(seriesKey)
        }
      })
      sortedSeriesNames = seriesOrder
    } else if (encoding.series.sort === 'alphabetical') {
      // alphabetical 排序：依照字母順序
      sortedSeriesNames.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    }

    // 建立全域的 category 排序（跨該 dataset 下所有 series），同 grid：
    // 相同的 category 在不同 series 中有相同的 categoryIndex，搭配類別軸或時間軸時才不會錯位
    const globalCategoryOrder: string[] = []
    const globalCategoryOrderSeen = new Set<string>()
    data.forEach((d) => {
      const categoryKey = resolveGroupKey(d, encoding.category, '')
      if (!globalCategoryOrderSeen.has(categoryKey)) {
        globalCategoryOrderSeen.add(categoryKey)
        globalCategoryOrder.push(categoryKey)
      }
    })
    let sortedCategoryNames: string[] = [...globalCategoryOrder]
    if (Array.isArray(encoding.category.sort)) {
      sortedCategoryNames = sortNamesBySpecifiedOrder(encoding.category.sort as string[], sortedCategoryNames)
    } else if (encoding.category.sort === 'alphabetical') {
      // alphabetical 排序：依照字母順序（original 即為原始資料中出現的順序）
      sortedCategoryNames.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))    } else if (encoding.category.sort === 'time' && isTimeCategory(encoding)) {
      // time 排序：依時間先後（類別宣告為時間時才有效）
      sortedCategoryNames = sortNamesByTime(globalCategoryOrder)
    }

    // 依據排序後的系列名稱來建立最終的資料結構
    const multivariateData: ModelDatumMultivariate[][] = []
    sortedSeriesNames.forEach((seriesName, seriesIndex) => {
      const seriesItems = seriesMap.get(seriesName)!
      
      // 依據 category 欄位將 series 內的資料分組
      const categoryMap = new Map<string, RawDataColumn[]>()
      seriesItems.forEach((d) => {
        const categoryKey = resolveGroupKey(d, encoding.category, '')
        if (!categoryMap.has(categoryKey)) {
          categoryMap.set(categoryKey, [])
        }
        categoryMap.get(categoryKey)!.push(d)
      })

      // 處理每個 category
      const seriesData: ModelDatumMultivariate[] = []
      // 依全域類別順序處理；該 series 沒有的類別略過（multivariate 不補空資料，以免散佈圖等出現無效的點）
      sortedCategoryNames.forEach((categoryName, categoryIndex) => {
        const categoryItems = categoryMap.get(categoryName)
        if (!categoryItems) {
          return
        }
        
        // MultivariateData 不進行聚合，直接處理每筆資料
        categoryItems.forEach((d, index) => {
          // 處理 multivariate 欄位，將多個維度的值收集起來
          const multivariate = encoding.multivariate.map((multiVariateDef, multiVariateIndex) => ({
            index: multiVariateIndex,
            name: multiVariateDef.name,
            value: (() => {
              const rawValue = (d as any)[multiVariateDef.from]
              // 時間維度：解析為 epoch 毫秒
              if (multiVariateDef.type === 'time') {
                return parseTimeValue(rawValue)
              }
              return typeof rawValue === 'number' ? rawValue : null
            })()
          }))

          const modelData: ModelDatumMultivariate = {
            id: d.id || `${datasetName}-${seriesName}-${categoryName}-${index}`,
            index,
            modelType: 'multivariate',
            name: d.name || '',
            data: d.data,
            value: null, // MultivariateData 的主要值在 values 陣列中，這裡設為 null
            color: getDatumColor(encoding, { 
              index, 
              seriesIndex,
              categoryIndex,
              datasetIndex,
              series: seriesName,
              category: categoryName,
              dataset: datasetName
            }, theme, colorKeys),
            multivariate,
            series: seriesName,
            seriesIndex: seriesIndex,
            category: categoryName,
            categoryIndex: categoryIndex
          }
          seriesData.push(modelData)
        })
      })

      multivariateData.push(seriesData)
    })

    result.push(multivariateData)
  })

  // encoding.color.by 為 'value' 時依數值（指定的維度）重新上色
  // 類別為時間時寫入 categoryTime
  result.forEach(dataset => applyCategoryTime(dataset, encoding))

    applyValueColors(result.map(dataset => dataset.flat()), 'multivariate', encoding, theme)

  return result
}
