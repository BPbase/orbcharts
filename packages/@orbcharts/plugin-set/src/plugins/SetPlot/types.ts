import type { Observable } from 'rxjs'
import type { ColorType, ModelDatumSeries } from '@orbcharts/core'

export type HighlightTarget = 'none' | 'datum' | 'series' | 'category' | 'group'

export type PaddingValue = number | `${number}%`

export interface Padding {
  top: number
  right: number
  bottom: number
  left: number
}

export interface PaddingParam {
  top: PaddingValue
  right: PaddingValue
  bottom: PaddingValue
  left: PaddingValue
}

export interface Layout {
  width: number
  height: number
  left: number
  top: number
  right: number
  bottom: number
  rootWidth: number
  rootHeight: number
}

export interface GraphicStyles {
  /** 繪圖區四周留白（像素或百分比字串） */
  padding: PaddingParam
  /** 預設 `'datum'` 依 ID，`'series'` 依系列，`'none'` 關閉高亮。`'category'` 與 `'group'` 沿用 ID。 */
  highlightTarget: HighlightTarget
  /** 預設高亮項目的 id 或 series 名稱，`null` 表示無預設高亮 */
  highlightDefault: string | null
  /** 未被高亮項目的不透明度上限（0–1），預設 0.3。 */
  unhighlightedOpacity: number
  /** 圖形進場與資料變化的動畫時間（毫秒），預設 500。 */
  transitionDuration: number
  /** 視窗縮放與平移的動畫時間（毫秒），預設 100。 */
  viewportTransitionDuration: number
  /** 進入或切換高亮目標的動畫時間（毫秒），預設 0。 */
  highlightEnterDuration: number
  /** 清除高亮、恢復原透明度的動畫時間（毫秒），預設 200。 */
  highlightLeaveDuration: number
  /** D3 緩動函式名稱 */
  transitionEase: string
}

export type ComputedDatumSeries = ModelDatumSeries & {
  visible: boolean
}

export type SetVisibleFilter = (datum: ModelDatumSeries) => boolean | null

export interface SetPlotExtendContext {
  layout$: Observable<Layout>
  computedData$: Observable<ComputedDatumSeries[][]>
  visibleComputedData$: Observable<ComputedDatumSeries[]>
  fontSizePx$: Observable<number>
  seriesHighlight$: Observable<ComputedDatumSeries[]>
}

// ---- plugin params ----

export interface SetPlotPluginParams {
  /** 共用視覺樣式（留白、高亮目標、動畫時間與緩動） */
  styles: GraphicStyles
  /** 依模型的完整系列名稱選取資料。'all' 顯示所有系列，空陣列不顯示任何系列，再套用 visibleFilter。 */
  visibleSeries: 'all' | string[]
  /** 過濾要顯示的集合或交集資料 */
  visibleFilter: SetVisibleFilter
  /** 當資料為多資料集時，使用第幾個 */
  datasetIndex: number
  /**
   * 資料圖形的繪製方式：`'canvas'`（預設）或 `'svg'`。
   * 支援 canvas 的 Layer：`Venn`。
   */
  graphicRenderer: 'svg' | 'canvas'
}

// ---- layer params ----

export interface SetPlotVennParams {
  /** 解析交集名稱所使用的分隔符號（會自動忽略前後空白），預設 `'&'`（例如 `'Web & Mobile'`） */
  intersectionSeparator: string
  /** 集合圓形填色透明度（0–1），預設 `0.45` */
  fillOpacity: number
  /** 集合圓形外框寬度（px），預設 `2` */
  strokeWidth: number
  /** 集合圓形外框顏色類型（`'data'` 依該集合資料色），預設 `'data'` */
  strokeColorType: ColorType
  /** 交集區塊高亮時的邊框寬度（px），預設 `2.5` */
  intersectionHighlightStrokeWidth: number
  /** 圖形正規化旋轉角度（弧度），預設 `Math.PI / 2` */
  orientation: number
  /** 是否顯示集合名稱標籤，預設 `true` */
  labelVisible: boolean
  /** 是否顯示集合與交集的數值標籤，預設 `true` */
  valueLabelVisible: boolean
  /** 標籤文字顏色類型，預設 `'primary'` */
  labelColorType: ColorType
}

export interface SetPlotAllLayerParams {
  Venn: SetPlotVennParams
}
