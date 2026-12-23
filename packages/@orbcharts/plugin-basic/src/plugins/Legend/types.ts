import type { NumberFormat } from '../../types/PluginParams'

import { Observable } from 'rxjs'
import type { ColorType, ModelDatumSeries } from '@orbcharts/core'
import type { GraphicStyles, Layout, Padding } from '../../types/PluginParams'
import { ComputedDatumSeries } from '../../types/ComputedData'
import type { Placement } from '../../types/Common'

// Legend 透過 updateShared() 公開、出現在 context.plugins$ 的 shared 內容
export interface LegendShared {
  // Legend 佔用圖表各邊的空間（依 placement 只會有一邊大於 0），圖表 Plugin 會據以加大留白避開 Legend
  occupiedPadding: Padding
}

export type LegendSymbol = 'auto' | 'rect' | 'circle' | 'hollowCircle' | 'line' | 'lineCircle' | 'lineHollowCircle' | 'area' | 'triangle'

export interface LegendDatum extends ComputedDatumSeries {
  datasetIndex: number
}

// context
export interface LegendExtendContext {
  datasetIndices$: Observable<number[]>
  layout$: Observable<Layout>
  fontSizePx$: Observable<number>
  SeriesDataMap$: Observable<Map<string, LegendDatum[]>>
  CategoryDataMap$: Observable<Map<string, LegendDatum[]>>
  // Legend layer 回報佔用的空間（傳入 null 表示撤回）
  updateOccupiedPadding: (padding: Padding | null) => void
}

// plugin params
export interface LegendPluginParams {
  styles: GraphicStyles
  visibleFilter: (datum: ModelDatumSeries) => boolean | null
  sort: ((a: ModelDatumSeries, b: ModelDatumSeries) => number) | null
  // container: Container
  /** 'auto' 合併具有可見資料圖層的資料集；數字只使用指定資料集。 */
  datasetIndex: number | 'auto'
}

// all layer params
export interface LegendAllLayerParams {
  Legend: LegendLegendParams
}

// -- layer params --

export interface LegendLegendParams {
  // position: 'top' | 'bottom' | 'left' | 'right'
  // justify: 'start' | 'center' | 'end'
  /** 分類圖例項目。auto 依資料產生；自訂項目以主題色描述圖形的語意。 */
  items: 'auto' | { label: string, colorType: ColorType, symbol?: LegendSymbol }[]
  placement: Placement
  padding: number
  backgroundColorType: ColorType
  strokeColorType: ColorType
  gap: number
  /** 分類圖示。'auto' 依可見資料圖層組合圖示，無法判斷時使用 'rect'。 */
  symbol: LegendSymbol
  /** 圖示寬度（px）。'auto' 依圖示形狀決定。 */
  symbolWidth: number | 'auto'
  /** 圖示高度（px）。'auto' 依圖示形狀決定。 */
  symbolHeight: number | 'auto'
  /** 矩形圖示的圓角半徑（px）。 */
  symbolRectRadius: number
  /** 連續色條的粗細（px），預設 14。 */
  colorBarThickness: number
  /**
   * 不建議使用，改用 symbolWidth。若要保留矩形，請指定 symbol 為 'rect'。
   * @deprecated 改用 symbolWidth。若要保留矩形，請指定 symbol 為 'rect'。
   */
  listRectWidth: number
  /**
   * 不建議使用，改用 symbolHeight，連續色條改用 colorBarThickness。
   * @deprecated 改用 symbolHeight，連續色條改用 colorBarThickness。
   */
  listRectHeight: number
  /**
   * 不建議使用，改用 symbolRectRadius。
   * @deprecated 改用 symbolRectRadius。
   */
  listRectRadius: number
  textColorType: ColorType
  /**
   * 圖例類型：'auto'（預設）在 encoding.color.by 為 'value' 時顯示連續色條，其餘顯示分類圖例；
   * 'category' 一律顯示分類圖例；'continuous' 顯示連續色條（沒有依數值上色時改為分類圖例）
   */
  legendType: 'auto' | 'category' | 'continuous'
  /** 連續色條的數值格式：d3-format 格式字串或函式 */
  valueFormat: NumberFormat
}
