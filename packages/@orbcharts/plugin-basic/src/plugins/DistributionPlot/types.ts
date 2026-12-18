import type { NumericAxisStyle } from '../../types/AxisParams'
import type { PositionedAxisTitleParams } from '../../utils/axisTitle'
import type { Observable } from 'rxjs'
import type { ModelDatumMultivariate } from '@orbcharts/core'
import type { GraphicStyles, Layout, NumberFormat, Padding } from '../../types/PluginParams'
import type { BoxSummary } from './statistics'

export interface DistributionPlotPluginParams {
  /** 圖形的繪製方式，預設 canvas。 */
  graphicRenderer: 'svg' | 'canvas'
  /** 資料集索引，從零開始。 */
  datasetIndex: number
  /** 使用的樣本維度。auto 取第一維，也可指定一個維度名稱或索引。 */
  sampleDimensions: 'auto' | [string | number]
  /** 決定哪些樣本參與繪製與統計。 */
  visibleFilter: (datum: ModelDatumMultivariate) => boolean
  /** 共用留白、轉場與反白樣式。 */
  styles: GraphicStyles
}
export interface DistributionPlotHistogramParams {
  /** 下界的統計欄名；auto 依圖表語系顯示。 */
  fromLabel: string
  /** 上界的統計欄名；auto 依圖表語系顯示。 */
  toLabel: string
  /** 筆數的統計欄名；auto 依圖表語系顯示。 */
  countLabel: string
  /** d3.bin 的分箱數量提示。auto 依所有可見樣本使用 Sturges 法則。 */
  binCount: number | 'auto'
}
export interface DistributionPlotBoxPlotParams {
  /** 下鬚的統計欄名；auto 依圖表語系顯示。 */
  lowLabel: string
  /** 第一四分位數的統計欄名；auto 依圖表語系顯示。 */
  q1Label: string
  /** 中位數的統計欄名；auto 依圖表語系顯示。 */
  medianLabel: string
  /** 第三四分位數的統計欄名；auto 依圖表語系顯示。 */
  q3Label: string
  /** 上鬚的統計欄名；auto 依圖表語系顯示。 */
  highLabel: string
  /** auto 由樣本計算。五個維度依序為下鬚、Q1、中位數、Q3、上鬚，每列提供一個箱體。 */
  boxDimensions: 'auto' | [string | number, string | number, string | number, string | number, string | number]
}
export interface DistributionPlotStripParams {
  /** 抖動點半徑，單位為像素。 */
  radius: number
}
export interface DistributionPlotValueAxisParams extends PositionedAxisTitleParams, NumericAxisStyle {
  /** 水平數值軸的刻度文字格式，auto 依圖表語系。 */
  tickFormat: NumberFormat
}
export interface DistributionPlotSwarmBubbleParams {
  /** 泡泡半徑範圍 `[最小半徑, 最大半徑]`（像素）。 */
  radiusRange: [number, number]
  /**
   * 決定泡泡大小的維度：
   * - `'auto'`（預設）：多維資料取第二個數值維度，單維資料取樣本維度
   * - `'none'`：所有泡泡使用相同半徑
   * - 字串或數字：指定維度名稱或零起算索引
   */
  sizeDimension: 'auto' | 'none' | string | number
  /** 泡泡碰撞避讓時的間距（像素），預設 1.5。 */
  collisionSpacing: number
}
export interface DistributionPlotBeeswarmParams {
  /** 蜂群點半徑（像素），預設 4.5。 */
  radius: number
  /** 點與點之間碰撞避讓的間距（像素），預設 1.5。 */
  collisionSpacing: number
}
export interface DistributionPlotViolinParams {
  /** 筆數的統計欄名；auto 依圖表語系顯示。 */
  countLabel: string
  /** 平均值的統計欄名；auto 依圖表語系顯示。 */
  meanLabel: string
  /** 中位數的統計欄名；auto 依圖表語系顯示。 */
  medianLabel: string
  /** 最小值的統計欄名；auto 依圖表語系顯示。 */
  minLabel: string
  /** 最大值的統計欄名；auto 依圖表語系顯示。 */
  maxLabel: string
  /** 核密度估計頻寬；`'auto'` 使用 Silverman 經驗法則。 */
  bandwidth: number | 'auto'
  /** 小提琴區域填色透明度（0 至 1），預設 0.35。 */
  fillOpacity: number
  /** 小提琴輪廓線寬度（像素），預設 1.5。 */
  strokeWidth: number
}
export interface DistributionPlotRidgelineParams {
  /** 筆數的統計欄名；auto 依圖表語系顯示。 */
  countLabel: string
  /** 平均值的統計欄名；auto 依圖表語系顯示。 */
  meanLabel: string
  /** 中位數的統計欄名；auto 依圖表語系顯示。 */
  medianLabel: string
  /** 最小值的統計欄名；auto 依圖表語系顯示。 */
  minLabel: string
  /** 最大值的統計欄名；auto 依圖表語系顯示。 */
  maxLabel: string
  /** 核密度估計頻寬；`'auto'` 使用 Silverman 經驗法則。 */
  bandwidth: number | 'auto'
  /** 相鄰山脊的重疊高度倍數（0.5 至 4），預設 1.5。 */
  overlap: number
  /** 山脊區域填色透明度（0 至 1），預設 0.72。 */
  fillOpacity: number
  /** 山脊輪廓線寬度（像素），預設 1.5。 */
  strokeWidth: number
}
export interface DistributionPlotAllLayerParams {
  Histogram: DistributionPlotHistogramParams
  BoxPlot: DistributionPlotBoxPlotParams
  Strip: DistributionPlotStripParams
  ValueAxis: DistributionPlotValueAxisParams
  SwarmBubble: DistributionPlotSwarmBubbleParams
  Beeswarm: DistributionPlotBeeswarmParams
  Violin: DistributionPlotViolinParams
  Ridgeline: DistributionPlotRidgelineParams
}

export interface Sample { datum: ModelDatumMultivariate, value: number }
export interface DistributionSeries {
  name: string
  samples: Sample[]
  bins: { low: number, high: number, samples: Sample[] }[]
  boxes: { summary: BoxSummary, datum: ModelDatumMultivariate, outliers: Sample[] }[]
}
export interface DistributionData {
  groups: DistributionSeries[]
  domain: [number, number]
  maxCount: number
}
export interface DistributionPlotExtendContext {
  axisOwner: number
  layout$: Observable<Layout>
  graphicLayout$: Observable<Layout>
  distribution$: Observable<DistributionData & { histogramActive: boolean }>
  highlightState$: Observable<import('../../types/PluginParams').HighlightSelection>
  highlight$: Observable<ModelDatumMultivariate[]>
  setStripActive: (active: boolean) => void
  /** 通知需要原始樣本的圖層（如 SwarmBubble、Beeswarm、Violin、Ridgeline）是否啟用。 */
  setSampleLayerActive: (layerName: string, active: boolean) => void
  setHistogramBins: (count: DistributionPlotHistogramParams['binCount'] | undefined) => void
  setBoxDimensions: (dimensions: DistributionPlotBoxPlotParams['boxDimensions'] | undefined) => void
  updateAxisRequiredPadding: (key: string, padding: Padding | null, measuredLayout?: Layout) => void
}
