
import { Observable } from 'rxjs'
import type { ColorType, ModelDatumSeries, EventData } from '@orbcharts/core'
import type { ContainerPosition, Container, GraphicStyles, Layout } from '../../types/PluginParams'
import { ComputedDatumSeries } from '../../types/ComputedData'
import type { ArcScaleType, Placement } from '../../types/Common'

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
  seriesContainerPosition$: Observable<ContainerPosition[]>
  DatumContainerPositionMap$: Observable<Map<string, ContainerPosition>>
}

// plugin params
export interface PartitionPlotPluginParams {
  /** Waffle、Funnel、ProgressRing 與 Indicator 的繪製方式，預設 canvas。 */
  graphicRenderer: 'svg' | 'canvas'
  styles: GraphicStyles
  visibleFilter: (datum: ModelDatumSeries) => boolean | null
  sort: ((a: ModelDatumSeries, b: ModelDatumSeries) => number) | null
  // seriesLabels: string[]
  container: Container
  separateSeries: boolean
  separateName: boolean
  // sumSeries: boolean
  datasetIndex: number
}

// all layer params
export interface PartitionPlotAllLayerParams {
  Bubble: PartitionPlotBubbleParams
  Pie: PartitionPlotPieParams
  PieEventText: PartitionPlotPieEventTextParams
  PieLabel: PartitionPlotPieLabelParams
  Rose: PartitionPlotRoseParams
  RoseLabel: PartitionPlotRoseLabelParams
  Indicator: PartitionPlotIndicatorParams
  Waffle: PartitionPlotWaffleParams
  Funnel: PartitionPlotFunnelParams
  ProgressRing: PartitionPlotProgressRingParams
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
  // highlightRIncrease: number
  arcScaleType: ArcScaleType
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

export interface PartitionPlotPieEventTextParams {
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
  labelCentroid: number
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
  arcScaleType: ArcScaleType
  angleIncreaseWhileHighlight: number
}

export interface PartitionPlotRoseLabelParams {
  outerRadius: number
  labelCentroid: number
  labelFn: ((d: ComputedDatumSeries) => string)
  labelColorType: ColorType
  arcScaleType: ArcScaleType
}

export interface PartitionPlotIndicatorParams {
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
