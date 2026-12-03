import type { Padding } from '../../types/PluginParams'

import { Observable, Subject } from 'rxjs'
import type { ColorType, ModelDatumSeries, EventData } from '@orbcharts/core'
import type { AxisPosition, ContainerPosition, ContainerPositionScaled, Container, GraphicStyles, Layout, VisibleFilter, XYAxis, CategoryAxis } from '../../types/PluginParams'
import { ComputedDatumMultivariate  } from '../../types/ComputedData'
import type { ArcScaleType, ContainerSize, Placement, TransformData } from '../../types/Common'

// context
export interface ComputedXYDatumMultivariate extends ComputedDatumMultivariate {
  axisX: number
  axisY: number
}
export type ComputedXYDataMultivariate = ComputedXYDatumMultivariate[][]

export interface ScatterPlotExtendContext {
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
   * 目前支援 canvas 的 Layer：Point、Bubble。
   */
  graphicRenderer: 'svg' | 'canvas'
}

// all layer params
export interface ScatterPlotAllLayerParams {
  Point: ScatterPlotPointParams
  Bubble: ScatterPlotBubbleParams
  XYGuide: ScatterPlotXYGuideParams
  XYAxes: ScatterPlotXYAxesParams
  XZoom: ScatterPlotXZoomParams
}

// -- layer params --
// export interface ScatterPlotBubbleParams {
//   bubble: {
//     // radiusMin: number // 對應value最小值
//     // radiusMax: number // 對應value最大值
//     sizeAdjust: number
//     arcScaleType: 'area' | 'radius',
//     valueLinearOpacity: [number, number]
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
  valueLinearOpacity: [number, number]
  arcScaleType: ArcScaleType
  sizeAdjust: number
}

export interface ScatterPlotXYGuideParams {
  xAxis: {
    showLine: boolean
    showLabel: boolean
    lineDashArray: string
    lineColorType: ColorType
    labelColorType: ColorType
    labelTextColorType: ColorType
    labelTextFormat: string | ((text: any) => string)
    labelPadding: number
    // labelRotate: number
  }
  yAxis: {
    showLine: boolean
    showLabel: boolean
    lineDashArray: string
    lineColorType: ColorType
    labelColorType: ColorType
    labelTextColorType: ColorType
    labelTextFormat: string | ((text: any) => string)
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
    tickFormat: string | ((text: d3.NumberValue) => string | d3.NumberValue)
    tickLineVisible: boolean
    tickPadding: number
    tickFullLine: boolean
    tickFullLineDasharray: string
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
    tickFormat: string | ((text: d3.NumberValue) => string | d3.NumberValue)
    tickLineVisible: boolean
    tickPadding: number
    tickFullLine: boolean
    tickFullLineDasharray: string
    tickColorType: ColorType
    // axisLineColor: string
    // axisLabelColor: string
    // tickTextRotate: number
    tickTextColorType: ColorType
  }
}


export interface ScatterPlotXZoomParams {

}

