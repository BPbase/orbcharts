


export interface EncodingDataset {
  from: string
  sort: 'original' | 'alphabetical' | string[]
  ignore?: boolean
}

export interface EncodingSeries {
  from: string
  sort: 'original' | 'alphabetical' | string[]
  ignore?: boolean
}

export interface EncodingCategory {
  from: string
  /** 'time' 為依時間先後排序（type 為 'time' 時才有效） */
  sort: 'original' | 'alphabetical' | 'time' | string[]
  ignore?: boolean
  /**
   * 類別的型別：'text'（預設）為文字；'time' 為時間，類別值可以是 Date、epoch 毫秒或 ISO 8601 字串
   * （只有日期或沒有時區的字串視為當地時間），解析結果寫入資料的 categoryTime，類別軸改以時間刻度與日期格式顯示
   */
  type?: 'text' | 'time'
}

export interface EncodingValueFoldItem {
  /** 資料的欄位 */
  from: string
  /** 展開後的 series 名稱 */
  name: string
}

export interface EncodingValue {
  from: string
  sort: 'original' | 'asc' | 'desc'
  aggregate: 'sum' | 'mean' | 'median' | 'min' | 'max' | 'count' | 'none'
  /**
   * 把多個數值欄位展開成 series（寬表格 → 長表格）：
   * - 'none'（預設）：不展開，value 取自 from
   * - 陣列：每一列依序展開成多筆，series 為各項的 name、value 為各項 from 欄位的值，此時忽略 from。
   *   資料本身也有 series 欄位時，series 名稱為「原本的 series + 空白 + name」（例如 '2330 MA20'）
   * 只影響 series、grid 資料；multivariate、graph、tree 資料不受影響
   */
  fold?: 'none' | EncodingValueFoldItem[]
}

export interface EncodingMultivariateItem {
  from: string
  name: string
  /**
   * 維度值的型別：'number'（預設）只接受數字；'time' 為時間，可以是 Date、epoch 毫秒或 ISO 8601 字串
   * （只有日期或沒有時區的字串視為當地時間），解析為 epoch 毫秒，無法解析時為 null
   */
  type?: 'number' | 'time'
}

export type EncodingMultivariate = EncodingMultivariateItem[]

export interface EncodingColor {
  /**
   * 顏色的依據：分類色（'index' | 'series' | 'category' | 'dataset'）依索引取 theme 的 data 色票；
   * 'value' 依數值取連續色階（theme 的 sequential 或 diverging）
   */
  by: 'index' | 'series' | 'category' | 'dataset' | 'value'
  /** by 為 'value' 時的色階：'sequential'（低 → 高，預設）或 'diverging'（以 midpoint 為中點） */
  scale?: 'sequential' | 'diverging'
  /**
   * by 為 'value' 時的數值範圍：'auto'（預設）為各 dataset 的最小值與最大值（diverging 時以 midpoint 為中心取對稱範圍）；
   * 或指定 [min, max]，超出範圍的值取兩端的顏色
   */
  domain?: 'auto' | [number, number]
  /** by 為 'value' 且 scale 為 'diverging' 時的中點數值，預設 0 */
  midpoint?: number
  /**
   * by 為 'value' 時，multivariate 資料以哪個維度上色：encoding.multivariate 的 name 或索引；
   * 'auto'（預設）為最後一個維度（若有維度名稱剛好是 'auto'，請改用索引指定）
   */
  dimension?: 'auto' | string | number
  /**
   * 指定名稱的顏色（by 為 'series'、'category'、'dataset' 時有效，名稱為對應的 series、類別或 dataset 名稱）：
   * - 'auto'（預設）：依順序取 theme 的 data 色票
   * - 物件：{ 名稱: 色票索引 | 色碼 }。色票索引（0 起算）會隨 theme 的淺色、深色切換；色碼為固定的顏色。
   *   未列出的名稱依原本的位置取色，並略過已被指定的色票索引
   */
  assign?: 'auto' | Record<string, number | string>
}

export interface Encoding {
  dataset: EncodingDataset
  series: EncodingSeries
  category: EncodingCategory
  value: EncodingValue
  multivariate: EncodingMultivariate
  color: EncodingColor
}