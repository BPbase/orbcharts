import type { CartesianAxisStyle, LegacyAxisParams, NumericAxisStyle } from '../../types/AxisParams'
import type { PositionedAxisTitleParams } from '../../utils/axisTitle'
import type { NumberFormat } from '../../types/PluginParams'
import type { Padding } from '../../types/PluginParams'
import * as d3 from 'd3'
import { Observable, BehaviorSubject } from 'rxjs'
import type { ColorType, Theme } from '@orbcharts/core'
import type {
  ContainerPositionScaled,
  GraphicStyles,
  Layout,
  VisibleFilter
} from '../../types/PluginParams'
import type { ComputedDatumGrid } from '../../types/ComputedData'
import type { ContainerSize } from '../../types/Common'

// ---- context ----

export interface RacingPlotExtendContext {
  axisOwner: number
  graphicLayout$: Observable<Layout>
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
  playing$: Observable<boolean>
  frameProgress: () => number
  togglePlayback: () => void
  // racing-specific
  currentFrameIndex$: BehaviorSubject<number>
  maxFrameIndex$: Observable<number>
  currentFrameLabel$: Observable<string>
  xScale$: Observable<(n: number) => number>
  racingRankedSeriesData$: Observable<ComputedDatumGrid[][]>
  computedRankedAmount$: Observable<number>
  rankedItemHeight$: Observable<number>
  rankedScaleList$: Observable<d3.ScalePoint<string>[]>
  // 軸 layer 回報需要的留白（傳入 null 表示撤回），plugin 彙整後用於計算 layout
  updateAxisRequiredPadding: (key: string, padding: Padding | null, measuredLayout?: Layout) => void
}

// ---- plugin params ----

export interface RacingPlotPluginParams {
  styles: GraphicStyles
  /** 依模型的完整系列名稱選取資料。'all' 顯示所有系列，空陣列不顯示任何系列，再套用 visibleFilter。 */
  visibleSeries: 'all' | string[]
  visibleFilter: VisibleFilter<'grid'>
  datasetIndex: number
  // valueAxis: {
  //   position: 'top' | 'bottom'
  // }
  rankedScale: {
    limit: number | 'auto'
  }
  /** 資料就緒後是否自動開始播放影格。 */
  autoplay: boolean
  loop: boolean
  frameInterval: number
  /**
   * 資料圖形（長條、泡泡）的繪製方式：'canvas'（預設）或 'svg'。canvas 在資料量大時明顯更流暢。
   * 座標軸、標籤（SeriesLabel、ValueLabel、FrameLabel）、Legend、Tooltip 等一律以 svg 繪製，不受此參數影響。
   * 目前支援 canvas 的 Layer：RacingBar、RacingBubble。
   */
  graphicRenderer: 'svg' | 'canvas'
}

// ---- all layer params ----

export interface RacingPlotAllLayerParams {
  RacingLine: RacingPlotRacingLineParams
  RacingAxes: RacingPlotRacingAxesParams
  RacingBar: RacingPlotRacingBarParams
  ValueLabel: RacingPlotValueLabelParams
  SeriesLabel: RacingPlotSeriesLabelParams
  FrameLabel: RacingPlotFrameLabelParams
  ValueAxis: RacingPlotValueAxisParams
  RacingBubble: RacingPlotRacingBubbleParams
}

// ---- layer params ----

export interface RacingPlotRacingBarParams {
  /** 長條寬度；'auto' 為依排名列高自動計算。null 已不建議使用（視同 'auto'） */
  barWidth: number | 'auto' | null
  barPadding: number
  barRadius: number | boolean
}

export interface RacingPlotValueLabelParams {
  padding: number
  colorType: ColorType
  valueFormat: NumberFormat
}

export interface RacingPlotSeriesLabelParams extends PositionedAxisTitleParams {
  seriesLabelPosition: 'inside-left' | 'inside-right' | 'outside'
  seriesLabelPadding: number
  seriesLabelColorType: ColorType
}

export interface RacingPlotFrameLabelParams {
  renderFn: (
    categoryLabel: string,
    frameIndex: number,
    data: ComputedDatumGrid[][]
  ) => string[] | string
  textAttrs: Array<{ [key: string]: string | number }>
  textStyles: Array<{ [key: string]: string | number }>
  paddingRight: number
  paddingBottom: number
}

export interface RacingPlotValueAxisParams extends PositionedAxisTitleParams, NumericAxisStyle, LegacyAxisParams {
  /** 刻度數量；'auto' 為依空間自動決定（避免文字重疊）。null 已不建議使用（視同 'auto'） */
  ticks: number | 'auto' | null
  tickFormat: NumberFormat
  placement: 'top' | 'bottom'
}

export interface RacingPlotRacingBubbleParams {
  force: {
    /** 拉向繪圖區中心的強度 */
    strength: number
    /** 速度衰減 */
    velocityDecay: number
    /** 泡泡之間的間距（像素） */
    collisionSpacing: number
  }
  bubbleLabel: {
    /** 泡泡中的文字（預設為 series 名稱） */
    labelFn: (d: ComputedDatumGrid) => string
    /** 文字顏色 */
    colorType: ColorType
    /** 文字寬度占泡泡直徑的比例；文字小於 6px 時不顯示 */
    fillRate: number
  }
}


export interface RacingPlotRacingAxesParams {
  xAxis: PositionedAxisTitleParams & CartesianAxisStyle
  yAxis: PositionedAxisTitleParams & NumericAxisStyle
  /** 兩軸共用的文字間距（px）。各軸明確設定的 tickPadding 優先。 */
  tickPadding: number
}

export interface RacingPlotRacingLineParams {
  /** 顯示目前線尾的圓點。 */
  pointVisible: boolean
  /** 線尾圓點半徑（px）。 */
  pointRadius: number
  /** 線尾圓點的填色來源。 */
  pointFillColorType: ColorType
  /** 線尾圓點的外框顏色來源。 */
  pointStrokeColorType: ColorType
  /** 線尾圓點的外框寬度（px）。 */
  pointStrokeWidth: number
  /** 只在所屬系列反白時顯示線尾圓點。 */
  pointOnlyShowHighlighted: boolean
  /** 折線寬度（px）。 */
  strokeWidth: number
  /** 顯示線尾的系列名稱與目前數值。 */
  labelVisible: boolean
}
