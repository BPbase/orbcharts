import type { SeriesPanelMode, PanelLabelParams, PanelHeading } from '../../utils/panel/grouping'
import type { CartesianAxisStyle, NumericAxisStyle, LegacyAxisParams } from '../../types/AxisParams'
import type { PositionedAxisTitleParams } from '../../utils/axisTitle'
import type { LineCurve, AreaCurve } from '../../utils/d3Registry'
import type { ReferenceValue } from '../../utils/referenceValues'
import type { CategoryLinkParam, CategoryLinkController } from '../../utils/categoryLink'
import type { BaseCategoryGuideParams } from '../../baseLayers/BaseCategoryGuide'
import type { BaseCategoryAxisParams } from '../../baseLayers/BaseCategoryAxis'
import type { NumberFormat, HighlightSelection } from '../../types/PluginParams'

import { Observable, Subject } from 'rxjs'
import type { ColorType, ModelDatumSeries, EventData } from '@orbcharts/core'
import type { ContainerPosition, ContainerPositionScaled, Container, GraphicStyles, Layout, Padding, VisibleFilter, ValueAxis, AxisPosition } from '../../types/PluginParams'
import { ComputedDatumGrid,  } from '../../types/ComputedData'
import type { ContainerSize, TransformData } from '../../types/Common'
import { BaseTooltipStyle, BaseTooltipUtils } from '../../baseLayers/types'
import type { CategoryAxisTickLabelLayout } from '../../baseLayers/BaseCategoryAxis'
import type { StackOffset, StackGroups } from '../../utils/stackLayout'

export type { GridCategoryScale } from '../../utils/continuousTime'
import type { GridCategoryScale } from '../../utils/continuousTime'

// GridPlot 透過 updateShared() 公開、出現在 context.plugins$ 的 shared 內容
export interface GridPlotShared {
  // 此 GridPlot 的軸（刻度）在各邊需要的留白；多個 GridPlot 取各邊最大值以對齊繪圖區
  requiredPadding: Padding
}

// context
export interface ComputedLayoutDatumGrid extends ComputedDatumGrid {
  axisX: number
  axisY: number
  axisYFromZero: number
}
export type ComputedAxesDataGrid = ComputedLayoutDatumGrid[][]

// 堆疊後有座標的資料（StackedBar、StackedArea 使用；座標為 stackedGraphicTransform$ 的圖形群組座標）
export interface ComputedStackedLayoutDatumGrid extends ComputedLayoutDatumGrid {
  /** 堆疊起點（靠近基準線的一端，數值單位；stackNormalize 時為比例） */
  stackStart: number
  /** 堆疊終點（遠離基準線的一端，數值單位；stackNormalize 時為比例）。axisY 為終點的座標 */
  stackEnd: number
  /** 所屬堆疊（stackGroups 分組後，同一個類別中第幾根） */
  stackGroupIndex: number
  /** 起點的座標 */
  axisYStart: number
}
export type ComputedStackedAxesDataGrid = ComputedStackedLayoutDatumGrid[][]

export interface GridPlotExtendContext {
  gridScaleOwner: number
  // 共用類別軸（縮放、輔助線、繪圖區對齊），見 utils/categoryLink.ts
  categoryLink: CategoryLinkController
  measurementLayout$: Observable<Layout>
  layout$: Observable<Layout>
  computedData$: Observable<ComputedDatumGrid[][]>
  fontSizePx$: Observable<number>
  containerSize$: Observable<ContainerSize>
  gridHighlight$: Observable<ComputedDatumGrid[]>
  gridHighlightState$: Observable<HighlightSelection>
  
  panelHeadings$: Observable<PanelHeading[]>
  isSeriesSeprate$: Observable<boolean>
  gridContainerPosition$: Observable<ContainerPositionScaled[]>
  measurementPositions$: Observable<ContainerPositionScaled[]>
  measurementAxesSize$: Observable<ContainerSize>
  gridAxesSize$: Observable<ContainerSize> // 軸轉後的尺寸
  gridAxesContainerSize$: Observable<ContainerSize> // 軸轉後的container尺寸
  seriesLabels$: Observable<string[]>
  SeriesDataMap$: Observable<Map<string, ComputedDatumGrid[]>>
  CategoryDataMap$: Observable<Map<string, ComputedDatumGrid[]>>
  computedAxesData$: Observable<ComputedAxesDataGrid> // 有座標的資料
  visibleComputedData$: Observable<ComputedDatumGrid[][]> // filter掉visible=false的資料
  visibleComputedAxesData$: Observable<ComputedAxesDataGrid>
  computedStackedData$: Observable<ComputedDatumGrid[][]> // value 為堆疊後的終點（依系列分面時為原始資料）
  categoryScaleDomainValue$: Observable<[number, number]>
  filteredMinMaxValue$: Observable<[number, number]>
  filteredStackedMinMaxValue$: Observable<[number, number]> // 類別範圍內堆疊後的數值範圍（含起點與終點）
  gridAxesTransform$: Observable<TransformData>
  gridAxesReverseTransform$: Observable<TransformData>
  gridGraphicTransform$: Observable<TransformData>
  gridGraphicReverseScale$: Observable<[number, number][]>
  hitPluginParams$: Observable<GridPlotPluginParams>
  initialCategoryAxis$: Observable<GridCategoryScale>
  zoomedCategoryAxis$: Observable<GridCategoryScale>
  categoryAxisPosition$: Observable<AxisPosition>
  // 軸 layer 回報自己需要的留白（傳入 null 表示撤回），plugin 彙整後用於計算 layout
  updateAxisRequiredPadding: (layerName: string, padding: Padding | null, measuredLayout?: Layout, shared?: Padding) => void
  // CategoryAxis 刻度文字的排版（未顯示 CategoryAxis 時為 null），供 CategoryGuide 的 labelRotate: 'auto' 對齊軸上的刻度文字
  categoryAxisTickLabelLayout$: Observable<CategoryAxisTickLabelLayout | null>
  updateCategoryAxisTickLabelLayout: (layout: CategoryAxisTickLabelLayout | null) => void
  // -- 堆疊（stackNormalize、stackOffset、stackGroups），StackedBar、StackedArea、StackedValueAxis 共用 --
  // 堆疊後有座標的資料（含隱藏的資料）
  stackedAxesData$: Observable<ComputedStackedAxesDataGrid>
  // 每個類別並排的堆疊數量（stackGroups）
  stackGroupAmount$: Observable<number>
  // 堆疊圖形群組的變形（依堆疊後的數值範圍，與 StackedValueAxis 一致）
  stackedGraphicTransform$: Observable<TransformData>
  stackedGraphicReverseScale$: Observable<[number, number][]>
  lineCategoryDataMap$: Observable<Map<string, ComputedDatumGrid[]>>
  lineAxesData$: Observable<ComputedAxesDataGrid>
  lineGraphicTransform$: Observable<TransformData>
  setLineAccumulate: (mode: GridPlotLineParams['accumulate']) => void
  setWaterfallSubtotals: (categories: string[] | null) => void
  activeBarParams$: Observable<GridPlotBarParams | null>
  setActiveBarParams: (params: GridPlotBarParams | null) => void
  // valueAxisPosition$: Observable<AxisPosition>
  // updateScaleDomain$: Subject<[number, number | "max"]> // zoom後要更新categoryAxis的scaleDomain
}

// plugin params
// export type SeriesDirection = 'row' | 'column' // default: 'row'

// export interface ValueAxis {
//   position: AxisPosition
//   /* scaleDomain說明
//    * [0] => min: 最小值, 'auto': 取最小值，但若大於0則保持為0
//    * [1] => max: 最大值, 'auto': 取最大值，但若小於0則保持為0
//    */ 
//   scaleDomain: [number | 'min' | 'auto', number | 'max' | 'auto']
//   scaleRange: [number, number]
//   label: string
// }

// export interface CategoryAxis {
//   position: AxisPosition
//   scaleDomain: [number, number | 'max']
//   scalePadding: number
//   label: string
// }

export interface GridPlotPluginParams {
  /**
   * 與哪些 Plugin 共用類別軸（縮放、輔助線、繪圖區對齊）：
   * - 'auto'（預設）：與同一張圖中其他 'auto' 的類別軸 Plugin 同一組
   * - 'none'：不與其他 Plugin 同步
   * - 其他字串：自訂群組名稱，相同名稱的 Plugin 同一組
   * 同一組的 Plugin 應有相同的類別（縮放範圍以類別索引同步）
   */
  categoryLink: CategoryLinkParam
  /** 預設依單筆資料強調。折線與區域只要包含選取的資料就會整段強調，只有直接命中的固定大小資料點會放大。unhighlightedOpacity 是淡化後的不透明度上限。 */
  styles: GraphicStyles
  /** 依模型的完整系列名稱選取資料。'all' 顯示所有系列，空陣列不顯示任何系列，再套用 visibleFilter。 */
  visibleSeries: 'all' | string[]
  visibleFilter: VisibleFilter<'grid'>
  container: Container
  // direction: 'vertical' | 'horizontal'
  direction: 'bottom-up' | 'top-down' | 'left-right' | 'right-left'
  valueScale: ValueAxis
  categoryScale: GridCategoryScale
  /** 分面方式。'none' 合併所有系列，'series' 依系列分面並共用尺度。 */
  separateBy: SeriesPanelMode
  datasetIndex: number
  /**
   * 資料圖形（長條、線、點等）的繪製方式：'canvas'（預設）或 'svg'。canvas 在資料量大時明顯更流暢。
   * 座標軸、輔助線、標籤、Legend、Tooltip 等一律以 svg 繪製，不受此參數影響。
   * 支援 canvas 的 Layer：Bar、DivergingBar、StackedBar、TriangleBar、Line、Area、StackedArea、Point、CategoryBubble、WaterfallBar、Lollipop、Dumbbell、Marimekko。
   */
  graphicRenderer: 'svg' | 'canvas'
  /**
   * 堆疊的 Layer（StackedBar、StackedArea）與 StackedValueAxis 是否將每個類別正規化為加總 100%（百分比堆疊）。
   * 負值以絕對值計算比例；StackedValueAxis 的 tickFormat 為 'auto' 時顯示百分比
   */
  stackNormalize: boolean
  /**
   * 堆疊的基準線：
   * - 'none'（預設）：從 0 開始堆疊，正值往上、負值往下分開堆疊
   * - 'expand'：同 'none' 並正規化為 100%（等同 stackNormalize: true）
   * - 'wiggle'：串流圖，調整基準線讓各層的起伏最小（適合非負數值）
   * - 'silhouette'：以 0 為中心上下對稱（適合非負數值）
   */
  stackOffset: StackOffset
  /**
   * 哪些 series 堆在同一根：'all'（預設）所有 series 堆在同一根；
   * string[][] 每個陣列為一組 series 名稱，各自堆成一根並排在同一個類別（分組堆疊），未列出的 series 各自成為一根
   */
  stackGroups: StackGroups
  /**
   * 往反方向繪製的 series 名稱（例如人口金字塔的女性）。數值軸以 0 對稱、刻度顯示絕對值；Tooltip 仍顯示原始數值。
   * 套用到所有資料圖形 Layer；預設 []（不反向）
   */
  mirrorSeries: string[]
  /** 雙向堆疊中跨越零點的系列名稱，例如李克特量表的中立選項。null 表示不置中；適用 none、expand 基準線。 */
  stackCenterSeries?: string | null
}

// all layer params
export interface GridPlotAllLayerParams {
  PanelLabel: PanelLabelParams
  Line: GridPlotLineParams
  Area: GridPlotAreaParams
  CategoryBubble: GridPlotCategoryBubbleParams
  Point: GridPlotPointParams
  CategoryGuide: GridPlotCategoryGuideParams
  Bar: GridPlotBarParams
  StackedBar: GridPlotStackedBarParams
  TriangleBar: GridPlotTriangleBarParams
  CategoryAxis: GridPlotCategoryAxisParams
  ValueAxis: GridPlotValueAxisParams
  StackedValueAxis: GridPlotStackedValueAxisParams
  CategoryZoom: GridPlotCategoryZoomParams
  DivergingBar: GridPlotDivergingBarParams
  StackedArea: GridPlotStackedAreaParams
  ReferenceLine: GridPlotReferenceLineParams
  ReferenceArea: GridPlotReferenceAreaParams
  ValueLabel: GridPlotValueLabelParams
  EndLabel: GridPlotEndLabelParams
  WaterfallBar: GridPlotWaterfallBarParams
  Lollipop: GridPlotLollipopParams
  Dumbbell: GridPlotLollipopParams
  Marimekko: GridPlotMarimekkoParams
}

// -- layer params --
export interface GridPlotWaterfallBarParams {
  /** 從零畫到當前累計值的小計類別名稱。小計列的 value 不再次加總。 */
  subtotalCategories: string[]
}
export interface GridPlotLollipopParams {
  /** 端點的半徑（px）。 */
  radius: number
  /** 連接線的寬度（px）。 */
  lineWidth: number
}
export interface GridPlotMarimekkoParams {
  /** 相鄰方格間的距離（px）。 */
  cellGap: number
}
export interface GridPlotLineParams {
  /** 依類別順序逐系列累計可見值：none 使用原值、sum 使用累計總和、percent 除以系列總和（0–1，總和為零時留空）。 */
  accumulate?: 'none' | 'sum' | 'percent'
  /** 折線插值使用的 D3 曲線名稱，預設 curveLinear。 */
  lineCurve: LineCurve
  lineWidth: number
  /** 折線虛線的實線與間隔長度（px），可用逗號或空白分隔；none 為實線。 */
  lineDashArray?: string
  // labelFn: (d: ComputedDatumSeries) => string
  // labelPositionFn: (d: ComputedDatumSeries) => 'top' | 'bottom' | 'left' | 'right' | 'center'
  // labelStyleFn: (d: ComputedDatumSeries) => string
  // labelFontSizeFn: (d: ComputedDatumSeries) => number
  // labelColorFn: (d: ComputedDatumSeries) => string
  // labelPadding: number
}

export interface GridPlotAreaParams {
  /** 面積邊界的 D3 曲線名稱，預設 curveLinear。 */
  lineCurve: AreaCurve
  /** 漸層起點與終點的不透明度，預設 [0.45, 0.05]。兩值相同時為均勻填色。 */
  linearGradientOpacity: [number, number]
}

export interface GridPlotPointParams {
  radius: number
  fillColorType: ColorType
  strokeColorType: ColorType
  strokeWidth: number
  // strokeWidthWhileHighlight: number
  onlyShowHighlighted: boolean
}

export interface GridPlotCategoryGuideParams {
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

export interface GridPlotDivergingBarParams {
  /** 長條寬度（px）；'auto' 為依空間自動計算。0 已不建議使用（視同 'auto'） */
  barWidth: number | 'auto'
  /** 群組內長條之間的間距（px）；barWidth 與 barGroupPadding 皆為 'auto' 時，長條很窄時會同步縮小 */
  barPadding: number
  /** 群組之間的間距：'auto'（預設）為類別寬度的 30%，但不超過 40px（類別多時與長條同步縮小）；number 為固定像素 */
  barGroupPadding: number | 'auto'
  barRadius: number | boolean
}

export interface GridPlotBarParams extends GridPlotDivergingBarParams {
  /** 並排方式：'compact' 依各類別有值的系列置中排列，所有長條等寬；'fixed' 為每個可見系列保留固定位置。數值 0 會佔位。 */
  groupLayout: 'compact' | 'fixed'
}

export interface GridPlotStackedBarParams {
  /** 長條寬度（px）；'auto' 為依空間自動計算。0 已不建議使用（視同 'auto'） */
  barWidth: number | 'auto'
  /** 群組之間的間距：'auto'（預設）為類別寬度的 30%，但不超過 10px（類別多時與長條同步縮小）；number 為固定像素 */
  barGroupPadding: number | 'auto'
  barRadius: number | boolean
  /** 同一個類別並排的堆疊（GridPlot 的 stackGroups 分組）之間的間距（px）；只有一根堆疊時不使用 */
  barPadding: number
}

export interface GridPlotStackedAreaParams {
  /** 曲線，d3 的曲線名稱（如 'curveLinear'、'curveMonotoneX'、'curveStepAfter'） */
  lineCurve: AreaCurve
  /** 填色的透明度 [底部, 頂部]（每一層各自由下往上漸層）；預設 [1, 1] 為不漸層 */
  linearGradientOpacity: [number, number]
}

export interface GridPlotTriangleBarParams {
  /** 長條寬度（px）；'auto' 為依空間自動計算。0 已不建議使用（視同 'auto'） */
  barWidth: number | 'auto'
  /** 群組內長條之間的間距（px）；barWidth 與 barGroupPadding 皆為 'auto' 時，長條很窄時會同步縮小 */
  barPadding: number
  /** 群組之間的間距：'auto'（預設）為類別寬度的 30%，但不超過 20px（類別多時與長條同步縮小）；number 為固定像素 */
  barGroupPadding: number | 'auto'
  linearGradientOpacity: [number, number]
}

export interface GridPlotCategoryAxisParams extends PositionedAxisTitleParams, CartesianAxisStyle, LegacyAxisParams {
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

export interface GridPlotValueAxisParams extends PositionedAxisTitleParams, NumericAxisStyle, LegacyAxisParams {
  /** 刻度數量；'auto' 為依空間自動決定（避免文字重疊）。null 已不建議使用（視同 'auto'） */
  ticks: number | 'auto' | null
  tickFormat: NumberFormat
  tickTextRotate: number
  /** 數值軸是否置於對側；'auto' 時同一張圖中 datasetIndex 最大的 GridPlot 會自動置於對側。 */
  opposite: boolean | 'auto'
}

export interface GridPlotStackedValueAxisParams extends GridPlotValueAxisParams {}

export interface GridPlotCategoryZoomParams {

}



export interface GridPlotReferenceLineParams {
  /** value 沿數值軸定位，category 沿類別軸定位。 */
  axis: 'value' | 'category'
  /** 固定數值或可見資料的統計值。data 為每筆資料畫一條短目標線。 */
  value: ReferenceValue | 'data'
  /** 類別名稱或從零開始的類別索引，axis 為 category 時使用。 */
  category: string | number
  /** 參考線旁的文字，空字串隱藏標籤。 */
  label: string
  /** 線條與文字的主題顏色。 */
  lineColorType: ColorType
  /** 線寬（px）。 */
  lineWidth: number
  /** 虛線線段與間隔長度（px）；none 為實線。 */
  lineDashArray: string
}
export interface GridPlotReferenceAreaParams {
  /** 底色區間起點，可為固定數值、mean、median、min 或 max。 */
  from: ReferenceValue
  /** 底色區間終點，使用與起點相同的數值或統計規則。 */
  to: ReferenceValue
  /** 區間底色的主題顏色。 */
  fillColorType: ColorType
  /** 區間底色的不透明度，範圍 0 至 1。 */
  fillOpacity: number
}
export interface GridPlotEndLabelParams {
  /** 文字與端點間的距離（px）。 */
  padding: number
  /** 文字顏色；data 使用該資料點的顏色。 */
  colorType: ColorType
}
export interface GridPlotValueLabelParams extends GridPlotEndLabelParams {
  /** 數值格式，auto 依圖表語系顯示。 */
  valueFormat: NumberFormat
}

export interface GridPlotCategoryBubbleParams {
  /** 最大泡泡直徑相對於類別間距的倍率。 */
  sizeFactor: number
  /** area 按面積映射數值，radius 按半徑映射數值。 */
  sizeScaleType: 'area' | 'radius'
  /** 數值範圍兩端對應的不透明度。 */
  opacityRange: [number, number]
  /** Draw measured zero values; missing observations are always omitted. */
  showZeroValue: boolean
}
