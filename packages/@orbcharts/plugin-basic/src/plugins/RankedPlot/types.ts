import type { CategoryLinkParam, CategoryLinkController } from '../../utils/categoryLink'
import type { BaseCategoryAxisParams } from '../../baseLayers/BaseCategoryAxis'
import type { Padding } from '../../types/PluginParams'
import * as d3 from 'd3'
import { Observable, Subject } from 'rxjs'
import type { ColorType, Theme } from '@orbcharts/core'
import type {
  AxisPosition,
  ContainerPosition,
  ContainerPositionScaled,
  GraphicStyles,
  Layout,
  VisibleFilter,
  CategoryAxis
} from '../../types/PluginParams'
import type { ComputedDatumGrid } from '../../types/ComputedData'
import type { ContainerSize, TransformData } from '../../types/Common'

// ---- context ----

export interface RankedPlotExtendContext {
  // 共用類別軸（縮放、輔助線、繪圖區對齊），見 utils/categoryLink.ts
  categoryLink: CategoryLinkController
  layout$: Observable<Layout>
  computedData$: Observable<ComputedDatumGrid[][]>
  fontSizePx$: Observable<number>
  containerSize$: Observable<ContainerSize>
  gridHighlight$: Observable<ComputedDatumGrid[]>
  gridContainerPosition$: Observable<ContainerPositionScaled[]>
  seriesLabels$: Observable<string[]>
  SeriesDataMap$: Observable<Map<string, ComputedDatumGrid[]>>
  CategoryDataMap$: Observable<Map<string, ComputedDatumGrid[]>>
  visibleComputedData$: Observable<ComputedDatumGrid[][]>
  // ordinal (category X axis)
  ordinalScale$: Observable<d3.ScaleLinear<number, number>>
  categoryScaleDomainValue$: Observable<[number, number]>
  zoomedCategoryAxis$: Observable<CategoryAxis>
  // axes transform (category always at bottom, ranking always at left)
  gridAxesSize$: Observable<ContainerSize>
  // gridAxesTransform$: Observable<TransformData>
  // gridAxesReverseTransform$: Observable<TransformData>
  // ranking
  rankedSeriesData$: Observable<ComputedDatumGrid[][]> // series sorted by sum desc
  computedRankedAmount$: Observable<number>
  rankedItemHeight$: Observable<number>
  rankedScaleList$: Observable<d3.ScalePoint<string>[]> // array of one scale
  // 軸 layer 回報需要的留白（傳入 null 表示撤回），plugin 彙整後用於計算 layout
  updateAxisRequiredPadding: (key: string, padding: Padding | null) => void
}

// ---- plugin params ----

export interface RankedAxis {
  limit: number | 'auto'
}

export interface RankedPlotPluginParams {
  /**
   * 與哪些 Plugin 共用類別軸（縮放、輔助線、繪圖區對齊）：
   * - 'auto'（預設）：與同一張圖中其他 'auto' 的類別軸 Plugin 同一組
   * - 'none'：不與其他 Plugin 同步
   * - 其他字串：自訂群組名稱，相同名稱的 Plugin 同一組
   * 同一組的 Plugin 應有相同的類別（縮放範圍以類別索引同步）
   */
  categoryLink: CategoryLinkParam
  styles: GraphicStyles
  visibleFilter: VisibleFilter<'grid'>
  categoryScale: CategoryAxis
  rankedScale: RankedAxis
  datasetIndex: number
  /**
   * 資料圖形的繪製方式：'canvas'（預設）或 'svg'。canvas 在資料量大時明顯更流暢。
   * 座標軸、輔助線、標籤、Legend、Tooltip 等一律以 svg 繪製，不受此參數影響。
   * 目前支援 canvas 的 Layer：RankedBubble。
   */
  graphicRenderer: 'svg' | 'canvas'
}

// ---- all layer params ----

export interface RankedPlotAllLayerParams {
  RankedBubble: RankedPlotRankedBubbleParams
  RankAxis: RankedPlotRankAxisParams
  CategoryGuide: RankedPlotCategoryGuideParams
  CategoryAxis: RankedPlotCategoryAxisParams
  CategoryZoom: RankedPlotCategoryZoomParams
}

// ---- layer params ----

export interface RankedPlotRankedBubbleParams {
  sizeAdjust: number
  arcScaleType: 'area' | 'radius'
  valueLinearOpacity: [number, number]
  showZeroValue: boolean
}

export interface RankedPlotRankAxisParams {
  label: string
  labelOffset: [number, number]
  labelColorType: ColorType
  seriesLabelPadding: number
  seriesLabelColorType: ColorType
}

export interface RankedPlotCategoryGuideParams {
  showLine: boolean
  /** 是否顯示類別標籤；'auto'（預設）為此 Plugin 顯示 CategoryAxis 時才顯示（避免沒有類別軸的面板把標籤畫到其他面板上） */
  showLabel: boolean | 'auto'
  lineDashArray: string
  lineColorType: ColorType
  labelColorType: ColorType
  labelTextColorType: ColorType
  labelTextFormat: string | ((text: any) => string)
  labelPadding: number
}

export interface RankedPlotCategoryAxisParams {
  label: string
  labelOffset: [number, number]
  labelColorType: ColorType
  axisLineVisible: boolean
  axisLineColorType: ColorType
  /**
   * 刻度：'all' 顯示全部、'auto' 空間不足時減少數量、number 指定數量。null 已不建議使用（視同 'auto'）。
   * 類別為時間時，'auto' 依時間單位選擇刻度，也可以用 { every: 'month', step?: number } 指定時間間隔
   */
  ticks: BaseCategoryAxisParams['ticks']
  /** 刻度文字格式：'auto' 文字類別原樣顯示、時間類別依刻度單位與語系顯示日期；時間類別可用 DateFormat */
  tickFormat: BaseCategoryAxisParams['tickFormat']
  tickLineVisible: boolean
  tickPadding: number
  tickFullLine: boolean
  tickFullLineDasharray: string
  tickColorType: ColorType
  /** 刻度文字旋轉角度；'auto' 為空間不足時自動旋轉（ticks 為 'auto' 時改以減少數量處理，視為 0） */
  tickTextRotate: number | 'auto'
  tickTextColorType: ColorType
  placement: 'top' | 'bottom'
}

export interface RankedPlotCategoryZoomParams {
  // empty
}
