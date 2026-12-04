import type { Observable } from 'rxjs'
import type { ModelDatumGrid } from '@orbcharts/core'
import type { GraphicStyles, Layout, Padding } from '../../types/PluginParams'
import type { MatrixLayout } from './layout'

export interface MatrixPlotPluginParams {
  /** grid 依系列與類別排列。calendar 依當地日期排列，每週一開始一欄。 */
  layout: 'grid' | 'calendar'
  /** 資料圖形的繪製方式，預設 canvas。 */
  graphicRenderer: 'svg' | 'canvas'
  /** 選取要顯示的資料集，索引從零開始。 */
  datasetIndex: number
  /** 篩選要顯示的資料點。 */
  visibleFilter: (datum: ModelDatumGrid) => boolean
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
  sizeAdjust: number
  /** area 以面積、radius 以半徑對應數值大小。 */
  arcScaleType: 'area' | 'radius'
  /** 最小與最大數值對應的不透明度。 */
  valueLinearOpacity: [number, number]
  /** 是否顯示零值泡泡，缺值一律留白。 */
  showZeroValue: boolean
}
export interface MatrixPlotAllLayerParams {
  HeatCell: MatrixPlotHeatCellParams
  MatrixBubble: MatrixPlotMatrixBubbleParams
  SeriesAxis: {}
  CategoryAxis: {}
}
export interface MatrixPlotExtendContext {
  layout$: Observable<Layout>
  matrix$: Observable<MatrixLayout>
  highlight$: Observable<ModelDatumGrid[]>
  updateAxisRequiredPadding: (key: string, padding: Padding | null) => void
}
