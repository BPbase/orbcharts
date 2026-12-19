import type { RawData, RawDatum, Encoding, EncodingValueFoldItem, ModelDatumFold } from '../types'
import { formatTimeKey, parseTimeValue } from './time'
import { sortNamesBySpecifiedOrder } from './commonUtils'

/**
 * 解析單筆資料在某個 Encoding 維度（dataset / series / category）上的分組 key。
 * 若該維度設定 ignore: true，所有資料一律回傳空字串，等於忽略此維度、全部視為同一組。
 * fallback 預設為空字串，避免內部佔位值外洩成使用者看得到的顯示文字（例如 name）。
 * 維度宣告 type: 'time'（類別）且值為 Date 物件或數字時，轉成可讀的時間名稱（見 formatTimeKey），
 * 讓相同時間的資料歸為同一組。
 */
export function resolveGroupKey(
  datum: RawDatum,
  dim: { from: string; ignore?: boolean; type?: string },
  fallback: string = ''
): string {
  if (dim.ignore) {
    return ''
  }
  const key = (datum as any)[dim.from]
  if (dim.type === 'time' && (key instanceof Date || typeof key === 'number')) {
    const time = parseTimeValue(key)
    return time === null ? fallback : formatTimeKey(time)
  }
  return key || fallback
}

// fold 展開後 series 與 value 使用的內部欄位（不會出現在 Plugin 收到的資料上）
const FOLD_SERIES_KEY = '__orbchartsFoldSeries__'
const FOLD_VALUE_KEY = '__orbchartsFoldValue__'
const FOLD_INFO_KEY = '__orbchartsFoldInfo__'

/** 取得 fold 展開時記錄的展開項目，供建立 series、grid 資料時寫入 fold 欄位 */
export function resolveFoldInfo (datum: RawDatum | undefined): { fold: ModelDatumFold } | {} {
  const fold = datum ? (datum as any)[FOLD_INFO_KEY] as ModelDatumFold | undefined : undefined
  return fold ? { fold } : {}
}

/** encoding.value.fold 是否有展開的設定 */
export function getValueFoldItems (encoding: Encoding): EncodingValueFoldItem[] | null {
  const fold = encoding.value.fold
  return Array.isArray(fold) && fold.length ? fold : null
}

/**
 * 套用 encoding.value.fold：把每一列的多個數值欄位展開成多筆（寬表格 → 長表格）
 * - fold 為 'none'：原樣回傳
 * - 展開後每筆的 series 為 fold 項目的 name（資料本身也有 series 欄位時為「原本的 series + 空白 + name」），
 *   value 為該項目 from 欄位的值；回傳的 encoding 的 series.from、value.from 指向內部欄位
 * - 原始資料有 id 時，展開後的 id 為 `${id}-${name}`，避免重複
 * - 另記錄展開項目的 name、from 及展開前的 series，建立資料時寫入 fold 欄位
 * 只用於 series、grid 資料的計算
 */
export function applyValueFold (rawData: RawData, encoding: Encoding): { rawData: RawData, encoding: Encoding } {
  const items = getValueFoldItems(encoding)
  if (!items) {
    return { rawData, encoding }
  }
  const foldRows = (rows: RawDatum[]): RawDatum[] => {
    const result: RawDatum[] = []
    rows.forEach(d => {
      const baseSeries = resolveGroupKey(d, encoding.series, '')
      items.forEach(item => {
        const folded: any = {
          ...d,
          [FOLD_SERIES_KEY]: baseSeries ? `${baseSeries} ${item.name}` : item.name,
          [FOLD_VALUE_KEY]: (d as any)[item.from],
          [FOLD_INFO_KEY]: { name: item.name, from: item.from, series: baseSeries }
        }
        if (d.id) {
          folded.id = `${d.id}-${item.name}`
        }
        result.push(folded)
      })
    })
    return result
  }
  const is2DArray = Array.isArray(rawData[0])
  const foldedData: RawData = is2DArray
    ? (rawData as RawDatum[][]).map(rows => foldRows(rows))
    : foldRows(rawData as RawDatum[])
  return {
    rawData: foldedData,
    encoding: {
      ...encoding,
      series: { ...encoding.series, from: FOLD_SERIES_KEY, ignore: false },
      value: { ...encoding.value, from: FOLD_VALUE_KEY }
    }
  }
}

/** 逐列解析 dataset，二維陣列以排序前的子陣列索引作為預設分組。 */
export function forEachDatasetRow (
  rawData: RawData,
  encoding: Encoding,
  visit: (key: string, row: RawDatum) => void
): void {
  const visitRows = (rows: RawDatum[], fallback: string) => {
    rows.forEach(row => visit(resolveGroupKey(row, encoding.dataset, fallback), row))
  }
  if (Array.isArray(rawData[0])) {
    (rawData as RawDatum[][]).forEach((rows, index) => visitRows(rows, `dataset-${index}`))
  } else {
    visitRows(rawData as RawDatum[], '')
  }
}

/** 依 encoding.dataset 把原始資料分組，保留出現的順序。 */
function groupRowsByDataset (rawData: RawData, encoding: Encoding): Map<string, RawDatum[]> {
  const datasetMap = new Map<string, RawDatum[]>()
  forEachDatasetRow(rawData, encoding, (key, row) => {
    if (!datasetMap.has(key)) {
      datasetMap.set(key, [])
    }
    datasetMap.get(key)!.push(row)
  })
  return datasetMap
}

/** Map 的鍵已按首次出現順序排列。排序只影響輸出索引，不改變原始分組。 */
export function sortDatasetNames (keys: Iterable<string>, sort: Encoding['dataset']['sort']): string[] {
  const names = Array.from(keys)
  if (Array.isArray(sort)) return sortNamesBySpecifiedOrder(sort, names)
  if (sort === 'alphabetical') {
    names.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  }
  return names
}

/** 逐組提供原始資料列、組名和排序後的 datasetIndex。 */
export function forEachDataset (
  rawData: RawData,
  encoding: Encoding,
  visit: (rows: RawDatum[], name: string, index: number) => void
): void {
  const groups = groupRowsByDataset(rawData, encoding)
  const names = sortDatasetNames(groups.keys(), encoding.dataset.sort)
  names.forEach((name, index) => visit(groups.get(name)!, name, index))
}

/** 依 encoding.series.sort 排出 series 名稱的順序（與各資料模型的排序規則相同） */
function sortSeriesNames (rows: RawDatum[], encoding: Encoding): string[] {
  const names: string[] = []
  const seen = new Set<string>()
  rows.forEach(d => {
    const key = resolveGroupKey(d, encoding.series, '')
    if (!seen.has(key)) {
      seen.add(key)
      names.push(key)
    }
  })
  const sort = encoding.series.sort
  if (Array.isArray(sort)) {
    return sortNamesBySpecifiedOrder(sort as string[], names)
  }
  if (sort === 'alphabetical') {
    return names.slice().sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  }
  return names
}

/** 跨 dataset 共用的系列色票順序。 */
export type SeriesColorKeys = string[]

/**
 * 整張圖共用的 series 顏色順序（encoding.color.by 為 'series' 時，各資料模型依 series 名稱在此順序中的位置取色）：
 * 1. 先放 value 那一側（series、grid 資料）的 series：有 fold 時為展開後的名稱，沒有時為原本的 series
 * 2. 再接上 multivariate 那一側（原本的 series）中還沒出現過的名稱
 * 只依原始資料與 encoding 計算，與畫面上有哪些 Plugin 無關；沒有 fold 時順序與各資料模型的 series 順序相同。
 * 各 dataset 依序共用一份去重的系列順序。
 */
export function resolveSeriesColorKeys (rawData: RawData, encoding: Encoding): SeriesColorKeys {
  const result = new Map<string, string[]>()
  const folded = applyValueFold(rawData, encoding)
  groupRowsByDataset(folded.rawData, folded.encoding).forEach((rows, datasetName) => {
    result.set(datasetName, sortSeriesNames(rows, folded.encoding))
  })
  if (folded.encoding !== encoding) {
    groupRowsByDataset(rawData, encoding).forEach((rows, datasetName) => {
      const keys = result.get(datasetName) ?? []
      const keySet = new Set(keys)
      sortSeriesNames(rows, encoding).forEach(name => {
        if (!keySet.has(name)) {
          keySet.add(name)
          keys.push(name)
        }
      })
      result.set(datasetName, keys)
    })
  }
  const datasets = sortDatasetNames(result.keys(), encoding.dataset.sort)
  return Array.from(new Set(datasets.flatMap(name => result.get(name) ?? [])))
}
