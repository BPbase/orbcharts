
import { Observable } from 'rxjs'
import type { ColorType, ModelDatumSeries, EventData } from '@orbcharts/core'
import type { ContainerPosition, Container, GraphicStyles, Layout } from '../../types/PluginParams'
import { ComputedDatumSeries } from '../../types/ComputedData'
import type { SizeScaleType, Placement } from '../../types/Common'

// context
export interface PartitionPlotExtendContext {
  layout$: Observable<Layout>
  computedData$: Observable<ComputedDatumSeries[][]>
  fontSizePx$: Observable<number>
  datumLabels$: Observable<string[]>
  separateSeries$: Observable<boolean>
  separateName$: Observable<boolean>
  computedSortedData$: Observable<ComputedDatumSeries[][]>
  visibleComputedSortedData$: Observable<ComputedDatumSeries[][]>
  datumList$: Observable<ComputedDatumSeries[]>
  seriesHighlight$: Observable<ComputedDatumSeries[]>
  seriesLabels$: Observable<string[]>
  SeriesDataMap$: Observable<Map<string, ComputedDatumSeries[]>>
  panelBoxes$: Observable<ContainerPosition[]>
  seriesContainerPosition$: Observable<ContainerPosition[]>
  DatumContainerPositionMap$: Observable<Map<string, ContainerPosition>>
}

// plugin params
export interface PartitionPlotPluginParams {
  /** auto 將部分圓弧與標籤置中；[x, y] 從原始圓心以 CSS 像素向右、向下位移。 */
  centerOffset: 'auto' | [number, number]
  /** Waffle、Funnel、ProgressRing、LiquidFill 與 GaugeNeedle 的繪製方式，預設 canvas。 */
  graphicRenderer: 'svg' | 'canvas'
  styles: GraphicStyles
  visibleFilter: (datum: ModelDatumSeries) => boolean | null
  sort: ((a: ModelDatumSeries, b: ModelDatumSeries) => number) | null
  // seriesLabels: string[]
  container: Container
  /** 分圖依據，none 合併繪製；name、category、series 各值各佔一格。 */
  separateBy: 'none' | 'name' | 'category' | 'series'
  /** @deprecated 改用 separateBy: "series"。 */
  separateSeries: boolean
  /** @deprecated 改用 separateBy: "name"。 */
  separateName: boolean
  // sumSeries: boolean
  datasetIndex: number
}

// all layer params
export interface PartitionPlotAllLayerParams {
  Bubble: PartitionPlotBubbleParams
  Pie: PartitionPlotPieParams
  CenterText: PartitionPlotCenterTextParams
  PanelLabel: PartitionPlotPanelLabelParams
  PieLabel: PartitionPlotPieLabelParams
  Rose: PartitionPlotRoseParams
  RoseLabel: PartitionPlotRoseLabelParams
  GaugeNeedle: PartitionPlotGaugeNeedleParams
  Waffle: PartitionPlotWaffleParams
  Funnel: PartitionPlotFunnelParams
  ProgressRing: PartitionPlotProgressRingParams
  LiquidFill: PartitionPlotLiquidFillParams
}

// -- layer params --
export interface PartitionPlotBubbleParams {
  force: {
    strength: number; // 泡泡引力
    velocityDecay: number; // 衰減數
    collisionSpacing: number // 泡泡間距
  }
  bubbleLabel: {
    labelFn: ((d: ComputedDatumSeries) => string)
    colorType: ColorType
    fillRate: number
    lineHeight: number
    maxLineLength: number
    wordBreakAll: boolean
  }
  /** area 讓面積與數值成正比，radius 讓半徑與數值成正比。 */
  sizeScaleType: SizeScaleType
  /** none 聚集所有泡泡，series 依系列分群，datum 讓每筆資料各有自己的位置。 */
  groupBy: 'none' | 'series' | 'datum'
  /** natural 依面積自然排列群中心，grid 依排名從左到右逐列排列群中心。 */
  groupLayout: 'natural' | 'grid'
  /** 棋盤列數。auto 依欄數與群數計算，也可指定正整數；固定欄數時，容量不足會自動增加列數。 */
  gridRows: 'auto' | number
  /** 棋盤每列欄數。auto 依指定列數與群數決定；列數也是 auto 時依容器比例決定。可指定正整數。 */
  gridColumns: 'auto' | number
  /** 棋盤依數值（系列群依數值總和）排名，預設 desc 由大到小，asc 由小到大。 */
  sortOrder: 'asc' | 'desc'
  /**
   * 是否只顯示文字（泡泡標籤雲）：true 時不填滿泡泡，文字大小依泡泡大小（數值）、以資料色顯示，泡泡之間不重疊。
   * 此時 bubbleLabel.colorType 不使用，文字不逐字斷行（只在空白處換行）
   */
  labelOnly: boolean
}

export interface PartitionPlotPieParams {
  outerRadius: number;
  innerRadius: number;
  outerRadiusWhileHighlight: number;
  startAngle: number;
  endAngle: number;
  padAngle: number;
  strokeColorType: ColorType;
  strokeWidth: number;
  cornerRadius: number;
}

export interface PartitionPlotCenterTextParams {
  renderFn: (d: EventData) => string[] | string | null
  textAttrs: Array<{ [key:string]: string | number }>
  textStyles: Array<{ [key:string]: string | number }>
}

export interface PartitionPlotPieLabelParams {
  // solidColor?: string;
  // colors?: string[];
  outerRadius: number
  outerRadiusWhileHighlight: number
  // innerRadius?: number;
  // enterDuration?: number
  startAngle: number
  endAngle: number
  /** 標籤位置相對於圓心到扇形質心向量的倍率。 */
  labelCentroidFactor: number
  // fontSize?: number
  labelFn: ((d: ComputedDatumSeries) => string)
  labelColorType: ColorType
}

export interface PartitionPlotRoseParams {
  outerRadius: number
  padAngle: number
  strokeColorType: ColorType
  strokeWidth: number
  cornerRadius: number
  /** area 按面積映射數值，radius 按半徑映射數值。 */
  sizeScaleType: SizeScaleType
  angleIncreaseWhileHighlight: number
}

export interface PartitionPlotRoseLabelParams {
  outerRadius: number
  /** 標籤位置相對於圓心到扇形質心向量的倍率。 */
  labelCentroidFactor: number
  labelFn: ((d: ComputedDatumSeries) => string)
  labelColorType: ColorType
  /** area 按面積映射數值，radius 按半徑映射數值。 */
  sizeScaleType: SizeScaleType
}

export interface PartitionPlotGaugeNeedleParams {
  /** 起始角度（弧度），零朝正上方。 */
  startAngle: number
  /** 結束角度（弧度）。 */
  endAngle: number
  /** 指針長度占容器半徑的比例。 */
  radius: number
  /** 指針形狀，可選線、針、圖釘或三角形。 */
  indicatorType: 'line' | 'needle' | 'pin' | 'triangle'
  /** 指針寬度（像素）。 */
  size: number
  /** 指針顏色，data 使用所在區段的資料色。 */
  colorType: ColorType
  // autoHighlight: boolean
  /** 以可見正數總和為滿刻度的讀值。 */
  value: number
}

export interface PartitionPlotWaffleParams {
  /** 每個面板的欄數，預設 10。欄數乘列數上限為 10,000 格。 */
  gridColumns: number
  /** 每個面板的列數，預設 10。 */
  gridRows: number
  /** percentage 依所有可見正值的占比分配格數；count 每一單位填一格。 */
  valueMode: 'percentage' | 'count'
  /** 填色從左下角開始。horizontal 由左往右逐列向上，vertical 由下往上逐欄向右。 */
  fillDirection: 'horizontal' | 'vertical'
  /** 每格的 SVG 路徑，座標範圍為 0 至 1。auto 使用方格。 */
  iconPath: string
}

export interface PartitionPlotFunnelParams {
  /** 是否顯示階段名稱與相對於上一階段的轉換率。 */
  labelVisible: boolean
}

export interface PartitionPlotProgressRingParams {
  /** 完整一圈所代表的目標數值，須大於零。 */
  targetValue: number
}

export interface PartitionPlotLiquidFillParams {
  /** 滿水位所代表的目標數值，須大於零（同 ProgressRing）；水位為顯示中的正數總和 / targetValue */
  targetValue: number
  /** 波高占液體圓半徑的比例；0 為平靜的水面 */
  waveAmplitude: number
  /** 液體圓的直徑內有幾個完整的波，須大於零 */
  waveCount: number
  /** 波浪移動一個波長所需的時間（毫秒）；0 為不播放波浪動畫 */
  waveDuration: number
  /** 是否在中央顯示百分比 */
  labelVisible: boolean
}

export interface PartitionPlotPanelLabelParams {
  /** 面板標題文字顏色。 */
  labelColorType: ColorType
}
