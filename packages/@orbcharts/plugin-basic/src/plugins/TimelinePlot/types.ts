import type { CartesianAxisStyle, LegacyAxisParams } from '../../types/AxisParams'
import type { PositionedAxisTitleParams } from '../../utils/axisTitle'
import type { Observable } from 'rxjs'
import type { TimeTicksEvery } from '../../utils/timeTicks'
import type { ModelDatumMultivariate } from '@orbcharts/core'
import type { DateFormat, GraphicStyles, Layout, Padding } from '../../types/PluginParams'
import type { TimelineData, TimelineDimensions } from './layout'

export interface TimelinePlotPluginParams {
  /** 資料圖形的繪製方式，預設 canvas。 */
  graphicRenderer: 'svg' | 'canvas'
  /** 資料集索引，從零開始。 */
  datasetIndex: number
  /** 篩選要顯示的任務或事件。 */
  visibleFilter: (datum: ModelDatumMultivariate) => boolean
  /** 留白、反白與轉場樣式。 */
  styles: GraphicStyles
}
export interface TimelinePlotTaskBarParams {
  /** 起訖維度的名稱或索引。auto 使用前兩個維度。 */
  intervalDimensions: 'auto' | [string | number, string | number]
}
export interface TimelinePlotMilestoneParams {
  /** 事件時間的維度名稱或索引。auto 使用第一個維度。 */
  timeDimension: string | number
  /** 顯示可容納的事件名稱。 */
  labelVisible: boolean
}
export interface TimelinePlotTimeAxisParams extends PositionedAxisTitleParams, CartesianAxisStyle, LegacyAxisParams {
  /** auto 依寬度選擇刻度；all 顯示資料時間，亦可指定數量或時間間隔。 */
  ticks: 'auto' | 'all' | number | TimeTicksEvery
  /** 時間刻度格式；auto 沿用 dateFormat。 */
  tickFormat: DateFormat
  /** 刻度文字的旋轉角度；auto 依空間調整。 */
  tickTextRotate: number | 'auto'
  /** 日期刻度格式。auto 依語系與時距選擇，也可傳入 d3 格式、Intl 選項或函式。 */
  dateFormat: DateFormat
}
export interface TimelinePlotReferenceLineParams {
  /** 參考時間（epoch 毫秒）。today 代表當地今天的零時。 */
  value: number | 'today'
  /** 參考線文字；空字串隱藏標籤。 */
  label: string
}
export interface TimelinePlotTimeBubbleParams {
  /** 事件時間與大小維度的名稱或索引。auto 依序使用前兩個維度。 */
  bubbleDimensions: 'auto' | [string | number, string | number]
  /** 最小與最大泡泡半徑（px），按數值絕對值以平方根縮放。列高不足時所有泡泡等比例縮小。 */
  radiusRange: [number, number]
  /** 相鄰泡泡邊緣的間距（px），擁擠時隨半徑縮小。 */
  collisionSpacing: number
}
export interface TimelinePlotAllLayerParams {
  TimeAxis: TimelinePlotTimeAxisParams
  TaskBar: TimelinePlotTaskBarParams
  Milestone: TimelinePlotMilestoneParams
  ReferenceLine: TimelinePlotReferenceLineParams
  TimeBubble: TimelinePlotTimeBubbleParams
}
export interface TimelinePlotExtendContext {
  timeline$: Observable<TimelineData>
  layout$: Observable<Layout>
  graphicLayout$: Observable<Layout>
  highlight$: Observable<ModelDatumMultivariate[]>
  updateDimensions: (patch: Partial<TimelineDimensions>) => void
  updateAxisRequiredPadding: (key: string, padding: Padding | null, measuredLayout?: Layout) => void
}
