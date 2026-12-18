import type { SeriesPanelMode, PanelLabelParams, PanelHeading } from '../../utils/panel/grouping'
import type { RangePanel } from '../../baseLayers/rangePanels'
import type { CartesianAxisStyle, NumericAxisStyle, LegacyAxisParams } from '../../types/AxisParams'
import type { PositionedAxisTitleParams } from '../../utils/axisTitle'
import type { CategoryLinkParam, CategoryLinkController } from '../../utils/categoryLink'
import type { DimensionsParam } from '../../utils/dimensions'
import type { CategoryListItem } from '../../utils/categoryList'
import type { BaseCategoryGuideParams } from '../../baseLayers/BaseCategoryGuide'
import type { BaseCategoryAxisParams } from '../../baseLayers/BaseCategoryAxis'
import type { NumberFormat } from '../../types/PluginParams'
import type { Padding } from '../../types/PluginParams'
import * as d3 from 'd3'
import { Observable, Subject } from 'rxjs'
import type { ColorType, EventData } from '@orbcharts/core'
import type {
  Container,
  ContainerPositionScaled,
  GraphicStyles,
  Layout,
  VisibleFilter,
  ValueAxis,
  CategoryAxis
} from '../../types/PluginParams'
import type { ComputedDatumMultivariate } from '../../types/ComputedData'
import type { ContainerSize, TransformData } from '../../types/Common'
import type { CategoryAxisTickLabelLayout } from '../../baseLayers/BaseCategoryAxis'

export type RangePlotPosition = 'left' | 'right'

// ---- context ----

export interface RangePlotExtendContext {
  axisOwner: number
  // 共用類別軸（縮放、輔助線、繪圖區對齊），見 utils/categoryLink.ts
  categoryLink: CategoryLinkController
  layout$: Observable<Layout>
  computedData$: Observable<ComputedDatumMultivariate[][]>
  fontSizePx$: Observable<number>
  containerSize$: Observable<ContainerSize>
  gridHighlightState$: Observable<import('../../types/PluginParams').HighlightSelection>
  gridHighlight$: Observable<ComputedDatumMultivariate[]>
  panelHeadings$: Observable<PanelHeading[]>
  measurementPositions$: Observable<ContainerPositionScaled[]>
  isSeriesSeprate$: Observable<boolean>
  rangePanels$: Observable<RangePanel[]>
  gridContainerPosition$: Observable<ContainerPositionScaled[]>
  seriesLabels$: Observable<string[]>
  categoryLabels$: Observable<string[]>  // 類別名稱（依 categoryIndex，所有 series 的類別）
  categoryList$: Observable<CategoryListItem[]>  // 類別清單（依 categoryIndex，含時間類別的時間）
  SeriesDataMap$: Observable<Map<string, ComputedDatumMultivariate[]>>
  visibleComputedData$: Observable<ComputedDatumMultivariate[][]>
  // ordinal (category axis) - maps categoryIndex to X screen position (horizontal)
  ordinalScale$: Observable<d3.ScaleLinear<number, number>>
  categoryScaleDomainValue$: Observable<[number, number]>
  // zoomedCategoryAxis$ always has position='bottom' (category axis is always at the bottom)
  zoomedCategoryAxis$: Observable<CategoryAxis>
  // axes sizing & transforms (for BaseCategoryAxis / BaseValueAxis)
  gridAxesSize$: Observable<ContainerSize>
  gridAxesContainerSize$: Observable<ContainerSize>
  gridAxesTransform$: Observable<TransformData>
  gridAxesReverseTransform$: Observable<TransformData>
  // value → local Y coordinate before panel scaling
  filteredMinMaxValue$: Observable<[number, number]>
  valueScale$: Observable<d3.ScaleLinear<number, number>>
  // 資料圖形 layer 回報使用的維度（索引；傳入 null 表示撤回），數值軸的範圍依顯示中的 layer 使用的維度計算；
  // 都沒有回報時使用所有維度
  updateValueDimensions: (key: string, dimensionIndexes: number[] | null) => void
  // 維度名稱（依 encoding.multivariate 的順序）
  dimensionNames$: Observable<string[]>
  // 軸 layer 回報需要的留白（傳入 null 表示撤回），plugin 彙整後用於計算 layout
  updateAxisRequiredPadding: (key: string, padding: Padding | null, measuredLayout?: Layout, shared?: Padding) => void
  // CategoryAxis 刻度文字的排版（未顯示 CategoryAxis 時為 null），供 CategoryGuide 的 labelRotate: 'auto' 對齊軸上的刻度文字
  categoryAxisTickLabelLayout$: Observable<CategoryAxisTickLabelLayout | null>
  updateCategoryAxisTickLabelLayout: (layout: CategoryAxisTickLabelLayout | null) => void
}

// ---- category axis (no position field — position comes from RangePlotPluginParams) ----

export interface RangePlotCategoryAxis {
  scaleDomain: [number, number | 'max']
  scalePadding: number
}

// ---- plugin params ----

export interface RangePlotPluginParams {
  /** 'none'（預設）合併所有系列，'series' 每個系列各一格，共用類別順序、縮放範圍與數值尺度。 */
  separateBy: SeriesPanelMode
  /** 分面時的欄列與間距。合併時保留設定，使用整個繪圖區。 */
  container: Container
  /**
   * 與哪些 Plugin 共用類別軸（縮放、輔助線、繪圖區對齊）：
   * - 'auto'（預設）：與同一張圖中其他 'auto' 的類別軸 Plugin 同一組
   * - 'none'：不與其他 Plugin 同步
   * - 其他字串：自訂群組名稱，相同名稱的 Plugin 同一組
   * 同一組的 Plugin 應有相同的類別（縮放範圍以類別索引同步）
   */
  categoryLink: CategoryLinkParam
  styles: GraphicStyles
  visibleFilter: VisibleFilter<'multivariate'>
  valueAxisPosition: RangePlotPosition
  categoryScale: RangePlotCategoryAxis
  valueScale: ValueAxis
  datasetIndex: number
  /**
   * 資料圖形的繪製方式：'canvas'（預設）或 'svg'。canvas 在資料量大時明顯更流暢。
   * 座標軸、輔助線、標籤、Legend、Tooltip 等一律以 svg 繪製，不受此參數影響。
   * 支援 canvas 的 Layer：RangeBar、Candlestick、RangeArea。
   */
  graphicRenderer: 'svg' | 'canvas'
}

// ---- all layer params ----

export interface RangePlotAllLayerParams {
  PanelLabel: PanelLabelParams
  RangeBar: RangePlotRangeBarParams
  CategoryAxis: RangePlotCategoryAxisParams
  CategoryZoom: RangePlotCategoryZoomParams
  ValueAxis: RangePlotValueAxisParams
  CategoryGuide: RangePlotCategoryGuideParams
  Candlestick: RangePlotCandlestickParams
  RangeArea: RangePlotRangeAreaParams
}

// ---- layer params ----

export interface RangePlotRangeBarParams {
  /**
   * 長條兩端對應的維度：'auto'（預設）為前兩個維度；或指定兩個維度的 name（encoding.multivariate 的 name）或索引，
   * 例如 ['low', 'high']。兩端的大小順序不限
   */
  rangeDimensions: DimensionsParam
  /** 長條寬度（px）；'auto' 為依類別寬度自動計算 */
  barWidth: number | 'auto'
  /** 同一類別中各 series 長條之間的間距（px）；barWidth 與 barGroupPadding 皆為 'auto' 時，長條很窄時會同步縮小 */
  barPadding: number
  /** 類別之間的間距：'auto'（預設）為類別寬度的 30%，但不超過 40px；number 為固定像素 */
  barGroupPadding: number | 'auto'
  /** 圓角：true 為長條寬度的一半、false 為不使用、number 為指定半徑（px） */
  barRadius: number | boolean
}

export interface RangePlotCategoryAxisParams extends PositionedAxisTitleParams, CartesianAxisStyle, LegacyAxisParams {
  /**
   * 刻度：'all' 顯示全部、'auto' 空間不足時減少數量、number 指定數量。null 已不建議使用（視同 'auto'）。
   * 類別為時間時，'auto' 依時間單位選擇刻度，也可以用 { every: 'month', step?: number } 指定時間間隔
   */
  ticks: BaseCategoryAxisParams['ticks']
  /** 刻度文字格式：'auto' 文字類別原樣顯示、時間類別依刻度單位與語系顯示日期；時間類別可用 DateFormat */
  tickFormat: BaseCategoryAxisParams['tickFormat']
  /** 刻度文字旋轉角度；'auto' 為空間不足時自動旋轉（ticks 為 'auto' 時改以減少數量處理，視為 0） */
  tickTextRotate: number | 'auto'
}

export interface RangePlotValueAxisParams extends PositionedAxisTitleParams, NumericAxisStyle, LegacyAxisParams {
  /** 刻度數量；'auto' 為依空間自動決定（避免文字重疊）。null 已不建議使用（視同 'auto'） */
  ticks: number | 'auto' | null
  tickFormat: NumberFormat
  tickTextRotate: number
}

export interface RangePlotCategoryZoomParams {
  // empty
}

export interface RangePlotCategoryGuideParams {
  /** 是否顯示游標輔助線。 */
  lineVisible: boolean
  /** 是否顯示類別標籤；'auto'（預設）為此 Plugin 顯示 CategoryAxis 時才顯示（避免沒有類別軸的面板把標籤畫到其他面板上） */
  labelVisible: boolean | 'auto'
  lineDashArray: string
  lineColorType: ColorType
  labelColorType: ColorType
  labelTextColorType: ColorType
  /** 標籤文字格式：'auto' 文字類別原樣顯示、時間類別依語系顯示日期；時間類別可用 DateFormat */
  labelTextFormat: BaseCategoryGuideParams['labelTextFormat']
  labelPadding: number
  /**
   * 標籤的旋轉角度（度）。'auto'（預設）：與 CategoryAxis 的刻度文字使用相同的角度、位置與對齊方式，
   * 讓標籤蓋住軸上對應的刻度文字（此時 labelPadding 不使用，改依 CategoryAxis 的 tickPadding）；
   * 未顯示 CategoryAxis 時視為 0
   */
  labelRotate: number | 'auto'
}

export interface RangePlotCandlestickParams {
  /** 開、高、低、收四個維度，auto 依 encoding.multivariate 的前四維，也可依序指定名稱或索引。 */
  ohlcDimensions: 'auto' | [string | number, string | number, string | number, string | number]
}

export interface RangePlotRangeAreaParams {
  /** 區間兩端的維度，auto 取前兩維，也可指定兩個名稱或索引；兩端大小順序不限。 */
  rangeDimensions: 'auto' | [string | number, string | number]
  /** 範圍面積的填色不透明度，範圍為 0 到 1。 */
  fillOpacity: number
}
