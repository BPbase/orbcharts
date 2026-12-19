import type { Observable } from 'rxjs'
import type { ColorType, ModelDatumSeries } from '@orbcharts/core'
import type { GraphicStyles, Layout, NumberFormat } from '../../types/PluginParams'
import type { ComputedDatumSeries } from '../../types/ComputedData'
import type { OrbitLayout, OrbitRadiusBy } from './orbitLayout'

// context
export interface OrbitPlotExtendContext {
  layout$: Observable<Layout>
  // 選取的 dataset 攤平後的資料（含 visible）
  computedData$: Observable<ComputedDatumSeries[]>
  // series 的順序（第一個在最內圈）
  seriesLabels$: Observable<string[]>
  seriesHighlight$: Observable<ComputedDatumSeries[]>
  // 軌道版面（泡泡大小、所在軌道的半徑、軌道線位置），OrbitBubble 與 OrbitRing 共用
  orbitLayout$: Observable<OrbitLayout>
}

// plugin params
export interface OrbitPlotPluginParams {
  /** OrbitBubble 的繪製方式：'canvas'（預設）或 'svg'；OrbitRing 一律以 svg 繪製 */
  graphicRenderer: 'svg' | 'canvas'
  /**
   * 泡泡排在哪個軌道：
   * - 'series'（預設）：每個 series 一個同心軌道，第一個 series 在最內圈
   * - 'value'：數值越大越靠近中心（最大值在中心、最小值在最外圈）
   */
  radiusBy: OrbitRadiusBy
  styles: GraphicStyles
  /** 依模型的完整系列名稱選取資料。'all' 顯示所有系列，空陣列不顯示任何系列，再套用 visibleFilter。 */
  visibleSeries: 'all' | string[]
  visibleFilter: (datum: ModelDatumSeries) => boolean | null
  datasetIndex: number
}

// all layer params
export interface OrbitPlotAllLayerParams {
  OrbitBubble: OrbitPlotOrbitBubbleParams
  OrbitRing: OrbitPlotOrbitRingParams
}

// -- layer params --
export interface OrbitPlotOrbitBubbleParams {
  force: {
    /** 拉向所在軌道（forceRadial）的強度 */
    strength: number
    /** 速度衰減 */
    velocityDecay: number
    /** 泡泡之間的間距（像素） */
    collisionSpacing: number
  }
  bubbleLabel: {
    /** 泡泡中的文字 */
    labelFn: (d: ComputedDatumSeries) => string
    /** 文字顏色 */
    colorType: ColorType
    /** 文字寬度占泡泡直徑的比例；文字小於 6px 時不顯示 */
    fillRate: number
  }
}

export interface OrbitPlotOrbitRingParams {
  /** 軌道線顏色 */
  lineColorType: ColorType
  /** 軌道線寬（像素） */
  lineWidth: number
  /** 軌道線的虛線樣式（SVG stroke-dasharray），'none' 為實線 */
  lineDashArray: string
  /** 是否顯示軌道標籤（radiusBy 為 'series' 時為 series 名稱，'value' 時為數值） */
  labelVisible: boolean
  /** 軌道標籤顏色 */
  labelColorType: ColorType
  /** radiusBy 為 'value' 時的軌道數量；'auto' 為依數值範圍取約 4 個整齊的數值 */
  ticks: number | 'auto'
  /** radiusBy 為 'value' 時的數值格式 */
  labelFormat: NumberFormat
}
