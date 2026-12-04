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
  /** d3.bin 的分箱數量提示。auto 依所有可見樣本使用 Sturges 法則。 */
  binCount: number | 'auto'
}
export interface DistributionPlotBoxPlotParams {
  /** auto 由樣本計算。五個維度依序為下鬚、Q1、中位數、Q3、上鬚，每列提供一個箱體。 */
  boxDimensions: 'auto' | [string | number, string | number, string | number, string | number, string | number]
}
export interface DistributionPlotStripParams {
  /** 抖動點半徑，單位為像素。 */
  radius: number
}
export interface DistributionPlotValueAxisParams {
  /** 水平數值軸的刻度文字格式，auto 依圖表語系。 */
  tickFormat: NumberFormat
}
export interface DistributionPlotAllLayerParams {
  Histogram: DistributionPlotHistogramParams
  BoxPlot: DistributionPlotBoxPlotParams
  Strip: DistributionPlotStripParams
  ValueAxis: DistributionPlotValueAxisParams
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
  layout$: Observable<Layout>
  distribution$: Observable<DistributionData>
  highlight$: Observable<ModelDatumMultivariate[]>
  setStripActive: (active: boolean) => void
  setHistogramBins: (count: DistributionPlotHistogramParams['binCount'] | undefined) => void
  setBoxDimensions: (dimensions: DistributionPlotBoxPlotParams['boxDimensions'] | undefined) => void
  updateAxisRequiredPadding: (key: string, padding: Padding | null) => void
}
