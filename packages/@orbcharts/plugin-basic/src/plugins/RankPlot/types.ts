import type { CartesianAxisStyle, LegacyAxisParams } from '../../types/AxisParams'
import type { PositionedAxisTitleParams } from '../../utils/axisTitle'
import type { GridPlotPointParams } from '../GridPlot/types'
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

export interface RankPlotExtendContext {
  // 共用類別軸（縮放、輔助線、繪圖區對齊），見 utils/categoryLink.ts
  categoryLink: CategoryLinkController
  layout$: Observable<Layout>
  computedData$: Observable<ComputedDatumGrid[][]>
  fontSizePx$: Observable<number>
  containerSize$: Observable<ContainerSize>
  gridHighlightState$: Observable<import('../../types/PluginParams').HighlightSelection>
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
  graphicRankedSeriesData$: Observable<ComputedDatumGrid[][]>
  rankedSeriesData$: Observable<ComputedDatumGrid[][]> // series sorted by sum desc
  computedRankedAmount$: Observable<number>
  rankedItemHeight$: Observable<number>
  rankedScaleList$: Observable<d3.ScalePoint<string>[]> // array of one scale
  /** 生效中的排名模式：'total'（依總和固定列）或 'category'（依各類別各自排名，凹凸圖） */
  rankMode$: Observable<'total' | 'category'>
  /** 各類別內部的 0-based 排名對照表（鍵值由 makeCategoryRankKey 產生） */
  categoryRankMap$: Observable<Map<string, number>>
  // 軸 layer 回報需要的留白（傳入 null 表示撤回），plugin 彙整後用於計算 layout
  axisOwner: number
  updateAxisRequiredPadding: (key: string, padding: Padding | null, measuredLayout?: Layout) => void
}

// ---- plugin params ----

export interface RankedAxis {
  /** 顯示的排名數量上限；`'auto'` 依容器高度自動決定 */
  limit: number | 'auto'
  /**
   * 排名計算方式：
   * - `'auto'`（預設）：顯示 `RankLine` 時依各類別各自排名（凹凸圖），否則依顯示範圍內總和排名（固定列）
   * - `'total'`：依顯示範圍內的數值總和排名，同一 series 固定在同一列
   * - `'category'`：依每個類別各自的數值排名，同一 series 的 Y 位置會隨類別排名起伏
   */
  rankBy: 'auto' | 'total' | 'category'
}

export interface RankPlotPluginParams {
  /**
   * 與哪些 Plugin 共用類別軸（縮放、輔助線、繪圖區對齊）：
   * - 'auto'（預設）：與同一張圖中其他 'auto' 的類別軸 Plugin 同一組
   * - 'none'：不與其他 Plugin 同步
   * - 其他字串：自訂群組名稱，相同名稱的 Plugin 同一組
   * 同一組的 Plugin 應有相同的類別（縮放範圍以類別索引同步）
   */
  categoryLink: CategoryLinkParam
  styles: GraphicStyles
  /** 依模型的完整系列名稱選取資料。'all' 顯示所有系列，空陣列不顯示任何系列，再套用 visibleFilter。 */
  visibleSeries: 'all' | string[]
  visibleFilter: VisibleFilter<'grid'>
  categoryScale: CategoryAxis
  rankedScale: RankedAxis
  datasetIndex: number
  /**
   * 資料圖形的繪製方式：'canvas'（預設）或 'svg'。canvas 在資料量大時明顯更流暢。
   * 座標軸、輔助線、標籤、Legend、Tooltip 等一律以 svg 繪製，不受此參數影響。
   * 目前支援 canvas 的 Layer：RankBubble、RankPoint、RankLine。
   */
  graphicRenderer: 'svg' | 'canvas'
}

// ---- all layer params ----

export interface RankPlotAllLayerParams {
  RankPoint: RankPlotRankPointParams
  RankBubble: RankPlotRankBubbleParams
  RankAxis: RankPlotRankAxisParams
  CategoryGuide: RankPlotCategoryGuideParams
  CategoryAxis: RankPlotCategoryAxisParams
  CategoryZoom: RankPlotCategoryZoomParams
  RankLine: RankPlotRankLineParams
}

// ---- layer params ----

export interface RankPlotRankPointParams extends GridPlotPointParams {
  /** Include ranks with a measured value of zero. */
  showZeroValue: boolean
}

export interface RankPlotRankBubbleParams {
  /** 最大泡泡直徑相對於排名列高的倍率。 */
  sizeFactor: number
  /** area 按面積映射數值，radius 按半徑映射數值。 */
  sizeScaleType: 'area' | 'radius'
  /** 數值範圍兩端對應的不透明度。 */
  opacityRange: [number, number]
  showZeroValue: boolean
}

export interface RankPlotRankAxisParams extends PositionedAxisTitleParams, CartesianAxisStyle {
  /** @deprecated 不建議使用，改用 tickPadding。 */
  seriesLabelPadding: number
  /** @deprecated 不建議使用，改用 tickTextColorType。 */
  seriesLabelColorType: ColorType
}

export interface RankPlotCategoryGuideParams {
  /** 是否顯示游標輔助線。 */
  lineVisible: boolean
  /** 是否顯示類別標籤；'auto'（預設）為此 Plugin 顯示 CategoryAxis 時才顯示（避免沒有類別軸的面板把標籤畫到其他面板上） */
  labelVisible: boolean | 'auto'
  lineDashArray: string
  lineColorType: ColorType
  labelColorType: ColorType
  labelTextColorType: ColorType
  labelTextFormat: string | ((text: any) => string)
  labelPadding: number
}

export interface RankPlotCategoryAxisParams extends PositionedAxisTitleParams, CartesianAxisStyle, LegacyAxisParams {
  /**
   * 刻度：'all' 顯示全部、'auto' 空間不足時減少數量、number 指定數量。null 已不建議使用（視同 'auto'）。
   * 類別為時間時，'auto' 依時間單位選擇刻度，也可以用 { every: 'month', step?: number } 指定時間間隔
   */
  ticks: BaseCategoryAxisParams['ticks']
  /** 刻度文字格式：'auto' 文字類別原樣顯示、時間類別依刻度單位與語系顯示日期；時間類別可用 DateFormat */
  tickFormat: BaseCategoryAxisParams['tickFormat']
  /** 刻度文字旋轉角度；'auto' 為空間不足時自動旋轉（ticks 為 'auto' 時改以減少數量處理，視為 0） */
  tickTextRotate: number | 'auto'
  placement: 'top' | 'bottom'
}

export interface RankPlotCategoryZoomParams {
  // empty
}

export type RankLineCurve =
  | 'curveBumpX'
  | 'curveLinear'
  | 'curveMonotoneX'
  | 'curveCatmullRom'
  | 'curveBasis'
  | 'curveNatural'
  | 'curveStep'
  | 'curveStepAfter'
  | 'curveStepBefore'

export interface RankPlotRankLineParams {
  /** 曲線類型，預設 `'curveBumpX'`（凹凸圖專用的水平切線 S 型曲線） */
  lineCurve: RankLineCurve
  /** 線條寬度（px），預設 `3` */
  lineWidth: number
  /** 線條透明度（0–1），預設 `0.85` */
  opacity: number
  /** 是否連接數值為 0 的資料點（與 `RankBubble.showZeroValue` 一致），預設 `false` */
  showZeroValue: boolean
}
