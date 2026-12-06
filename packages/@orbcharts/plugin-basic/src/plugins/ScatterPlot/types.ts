import type { NumberFormat } from '../../types/PluginParams'
import type { Padding } from '../../types/PluginParams'

import { Observable, Subject } from 'rxjs'
import type { ColorType, ModelDatumSeries, EventData } from '@orbcharts/core'
import type { AxisPosition, ContainerPosition, ContainerPositionScaled, Container, GraphicStyles, Layout, VisibleFilter, XYAxis, CategoryAxis } from '../../types/PluginParams'
import { ComputedDatumMultivariate  } from '../../types/ComputedData'
import type { SizeScaleType, ContainerSize, Placement, TransformData } from '../../types/Common'

// context
export interface ComputedXYDatumMultivariate extends ComputedDatumMultivariate {
  axisX: number
  axisY: number
}
export type ComputedXYDataMultivariate = ComputedXYDatumMultivariate[][]

export interface ScatterPlotExtendContext {
  /** 切換可見影格；關閉播放器時以 null 還原所有點。 */
  setFrame: (frame: { index: number, value?: number } | null) => void
  layout$: Observable<Layout>
  computedData$: Observable<ComputedDatumMultivariate[][]>
  fontSizePx$: Observable<number>
  isSeriesSeprate$: Observable<boolean>
  containerPosition$: Observable<ContainerPositionScaled[]>
  containerSize$: Observable<ContainerSize>
  highlight$: Observable<ComputedDatumMultivariate[]>
  
  seriesLabels$: Observable<string[]>
  SeriesDataMap$: Observable<Map<string, ComputedDatumMultivariate[]>>
  valueLabels$: Observable<string[]>
  xyMinMax$: Observable<{ // xy
    minX: number
    maxX: number
    minY: number
    maxY: number
  }>
  xyValueIndex$: Observable<[number, number]> // xy
  filteredXYMinMaxData$: Observable<{ // xy
    datumList: ComputedXYDatumMultivariate[]
    minXDatum: ComputedXYDatumMultivariate | null
    maxXDatum: ComputedXYDatumMultivariate | null
    minYDatum: ComputedXYDatumMultivariate | null
    maxYDatum: ComputedXYDatumMultivariate | null
  }>
  visibleComputedData$: Observable<ComputedDatumMultivariate[][]>
  visibleComputedRankingByIndexData$: Observable<ComputedDatumMultivariate[][]> // ranking
  visibleComputedXYData$: Observable<ComputedXYDataMultivariate> // xy
  graphicTransform$: Observable<TransformData>
  graphicReverseScale$: Observable<[number, number][]>
  xScale$: Observable<d3.ScaleLinear<number, number>>
  // xSumScale$: Observable<d3.ScaleLinear<number, number>>
  yScale$: Observable<d3.ScaleLinear<number, number>>
  
  zoomedXAxis$: Observable<XYAxis>
  yAxis$: Observable<XYAxis>
  
  // 軸 layer 回報需要的留白（傳入 null 表示撤回），plugin 彙整後用於計算 layout
  /** Publish a layer's computed count range for a continuous legend. */
  setCountDomain?: (domain: [number, number] | null) => void
  updateAxisRequiredPadding: (key: string, padding: Padding | null) => void
}

// plugin params
export interface ScatterPlotPluginParams {
  styles: GraphicStyles
  visibleFilter: VisibleFilter<'grid'>
  container: Container
  xScale: XYAxis
  yScale: XYAxis
  separateSeries: boolean
  datasetIndex: number
  /**
   * 資料圖形（點、泡泡）的繪製方式：'canvas'（預設）或 'svg'。canvas 在資料量大時明顯更流暢。
   * 座標軸、輔助線、標籤、Legend、Tooltip 等一律以 svg 繪製，不受此參數影響。
   * 支援 canvas 的 Layer：Point、Bubble、TrendLine、DensityContour、ConnectedLine。
   */
  graphicRenderer: 'svg' | 'canvas'
  /** FramePlayer 分幀的維度名稱或從 0 起算的索引；'none' 關閉分幀。 */
  frameDimension: number | string
  /** 資料就緒後是否自動開始播放影格，預設 true。 */
  autoplay: boolean
  /** 到最後一幀後是否回到第一幀繼續播放，預設 false。 */
  loop: boolean
}

// all layer params
export interface ScatterPlotAllLayerParams {
  Point: ScatterPlotPointParams
  Bubble: ScatterPlotBubbleParams
  XYGuide: ScatterPlotXYGuideParams
  XYAxes: ScatterPlotXYAxesParams
  XZoom: ScatterPlotXZoomParams
  QuadrantGuide: ScatterPlotQuadrantGuideParams
  PointLabel: ScatterPlotPointLabelParams
  TrendLine: ScatterPlotTrendLineParams
  FramePlayer: ScatterPlotFramePlayerParams
  DensityContour: ScatterPlotDensityContourParams
  ConnectedLine: ScatterPlotConnectedLineParams
}

// -- layer params --
// export interface ScatterPlotBubbleParams {
//   bubble: {
//     // radiusMin: number // 對應value最小值
//     // radiusMax: number // 對應value最大值
//     sizeFactor: number
//     sizeScaleType: 'area' | 'radius',
//     opacityRange: [number, number]
//   }
//   itemLabel: {
//     padding: number
//     // rotate: number
//     colorType: ColorType
//   }
//   axisLabel: {
//     offset: [number, number]
//     colorType: ColorType
//   }
//   rankingAmount: 'auto' | number
// }

export interface ScatterPlotPointParams {
  radius: number
  fillColorType: ColorType
  strokeColorType: ColorType
  strokeWidth: number
}

export interface ScatterPlotBubbleParams {
  // radius: number
  fillColorType: ColorType
  strokeColorType: ColorType
  strokeWidth: number
  /** 數值範圍兩端對應的不透明度。 */
  opacityRange: [number, number]
  /** area 按面積映射數值，radius 按半徑映射數值。 */
  sizeScaleType: SizeScaleType
  /** 泡泡半徑比例尺相對於繪圖區短邊一半的縮放倍率。 */
  sizeFactor: number
}

export interface ScatterPlotXYGuideParams {
  xAxis: {
    /** 是否顯示游標輔助線。 */
    lineVisible: boolean
    /** 是否顯示游標輔助線的標籤。 */
    labelVisible: boolean
    lineDashArray: string
    lineColorType: ColorType
    labelColorType: ColorType
    labelTextColorType: ColorType
    labelTextFormat: NumberFormat
    labelPadding: number
    // labelRotate: number
  }
  yAxis: {
    /** 是否顯示游標輔助線。 */
    lineVisible: boolean
    /** 是否顯示游標輔助線的標籤。 */
    labelVisible: boolean
    lineDashArray: string
    lineColorType: ColorType
    labelColorType: ColorType
    labelTextColorType: ColorType
    labelTextFormat: NumberFormat
    labelPadding: number
    // labelRotate: number
  }
}

export interface ScatterPlotXYAxesParams {
  xAxis: {
    label: string
    labelOffset: [number, number]
    labelColorType: ColorType
    axisLineVisible: boolean
    axisLineColorType: ColorType
    /** 刻度數量；'auto' 為依空間自動決定（避免文字重疊）。null 已不建議使用（視同 'auto'） */
    ticks: number | 'auto' | null
    tickFormat: NumberFormat
    tickLineVisible: boolean
    tickPadding: number
    tickFullLine: boolean
    /** 刻度線的 SVG 虛線樣式。 */
    tickLineDashArray: string
    tickColorType: ColorType
    // axisLineColor: string
    // axisLabelColor: string
    // tickTextRotate: number
    tickTextColorType: ColorType
  }
  yAxis: {
    label: string
    labelOffset: [number, number]
    labelColorType: ColorType
    axisLineVisible: boolean
    axisLineColorType: ColorType
    /** 刻度數量；'auto' 為依空間自動決定（避免文字重疊）。null 已不建議使用（視同 'auto'） */
    ticks: number | 'auto' | null
    tickFormat: NumberFormat
    tickLineVisible: boolean
    tickPadding: number
    tickFullLine: boolean
    /** 刻度線的 SVG 虛線樣式。 */
    tickLineDashArray: string
    tickColorType: ColorType
    // axisLineColor: string
    // axisLabelColor: string
    // tickTextRotate: number
    tickTextColorType: ColorType
  }
}


export interface ScatterPlotXZoomParams {

}


export interface ScatterPlotQuadrantGuideParams {
  /** X 分界值。auto 使用面板可見資料 X 範圍的中點。 */
  xValue: number | 'auto'
  /** Y 分界值。auto 使用面板可見資料 Y 範圍的中點。 */
  yValue: number | 'auto'
  /** 左上、右上、左下、右下的標題。空字串隱藏該標題。 */
  titles: [string, string, string, string]
}

export interface ScatterPlotPointLabelParams {
  /** 由資料點產生標籤文字。回傳空字串可略過該點。 */
  labelFn: (datum: ComputedDatumMultivariate) => string
  /** 標籤文字顏色。 */
  labelColorType: ColorType
}

export interface ScatterPlotTrendLineParams {
  /** 迴歸線顏色。 */
  lineColorType: ColorType
  /** 迴歸線寬（像素）。 */
  strokeWidth: number
}

export interface ScatterPlotFramePlayerParams {
  /** 自動切到下一幀的間隔（毫秒），預設 1000。 */
  frameInterval: number
}

export interface ScatterPlotDensityContourParams {
  /** 核密度估計的頻寬（像素）；'auto' 使用 D3 預設頻寬。 */
  bandwidth: number | 'auto'
  /** 等高線填色，巢狀色帶由疊色呈現密度。 */
  fillColorType: ColorType
}

export interface ScatterPlotConnectedLineParams {
  /** 各系列連線順序的維度名稱或索引；'auto' 沿用系列中的資料順序。 */
  orderDimension: number | string
  /** 連線顏色；'data' 使用系列首點的顏色。 */
  lineColorType: ColorType
  /** 連線寬度（像素）。 */
  strokeWidth: number
}
