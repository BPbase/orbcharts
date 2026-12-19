import type { CartesianAxisStyle } from '../../types/AxisParams'
import type { PositionedAxisTitleParams } from '../../utils/axisTitle'
import type { Observable } from 'rxjs'
import type { ModelDatumGraphEdge, ModelDatumGrid } from '@orbcharts/core'
import type { GraphicStyles, Layout, Padding } from '../../types/PluginParams'
import type { MatrixLayout } from './layout'

export interface MatrixPlotPluginParams {
  /** grid 依系列與類別排列。calendar 依當地日期按週排列。adjacency 使用 graph 節點作為兩軸，列為來源、欄為目標。 */
  layout: 'grid' | 'calendar' | 'adjacency'
  /** 資料圖形的繪製方式，預設 canvas。 */
  graphicRenderer: 'svg' | 'canvas'
  /** 選取要顯示的資料集，索引從零開始。 */
  datasetIndex: number
  /** 依模型的完整系列名稱選取資料。'all' 顯示所有系列，空陣列不顯示任何系列，再套用 visibleFilter。 */
  visibleSeries: 'all' | string[]
  /** 篩選 grid 資料點或 adjacency 的 graph 連線。 */
  visibleFilter: (datum: ModelDatumGrid | ModelDatumGraphEdge) => boolean
  /** grid 共用類別軸群組。auto 加入預設群組，none 獨立顯示，也可指定群組名稱。 */
  categoryLink: string
  /** 圖表留白、反白與轉場樣式。 */
  styles: GraphicStyles
}
export interface MatrixPlotHeatCellParams {
  /** 相鄰色塊之間的間距，單位為像素。 */
  cellGap: number
}
export interface MatrixPlotMatrixBubbleParams {
  /** 最大泡泡直徑占格子短邊的比例。 */
  sizeFactor: number
  /** area 以面積、radius 以半徑對應數值大小。 */
  sizeScaleType: 'area' | 'radius'
  /** 最小與最大數值對應的不透明度。 */
  opacityRange: [number, number]
  /** 是否顯示零值泡泡，缺值一律留白。 */
  showZeroValue: boolean
}
export interface MatrixAxisParams extends PositionedAxisTitleParams, CartesianAxisStyle {}

export interface MatrixPlotAllLayerParams {
  HeatCell: MatrixPlotHeatCellParams
  MatrixBubble: MatrixPlotMatrixBubbleParams
  SeriesAxis: MatrixAxisParams
  CategoryAxis: MatrixAxisParams
}
export interface MatrixPlotExtendContext {
  layout$: Observable<Layout>
  graphicLayout$: Observable<Layout>
  matrix$: Observable<MatrixLayout>
  highlight$: Observable<(ModelDatumGrid | ModelDatumGraphEdge)[]>
  updateAxisRequiredPadding: (key: string, padding: Padding | null, measuredLayout?: Layout) => void
}
