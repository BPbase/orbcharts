import type { PositionedAxisTitleParams } from '../../utils/axisTitle'
import type { LineCurve } from '../../utils/d3Registry'
import type { Observable } from 'rxjs'
import type { ColorType, ModelDatumGrid } from '@orbcharts/core'
import type { GraphicStyles, Layout, NumberFormat, Padding, VisibleFilter } from '../../types/PluginParams'
import type { ComputedDatumGrid } from '../../types/ComputedData'
import type { StackGroups, StackLayout, StackOffset } from '../../utils/stackLayout'

/** 極座標版面幾何資訊（繪圖中心與內外半徑，單位 px） */
export interface PolarGeometry {
  /** 圓心 X 座標（相對繪圖區左上角，含 layout.left） */
  cx: number
  /** 圓心 Y 座標（相對繪圖區左上角，含 layout.top） */
  cy: number
  /** 內圓半徑（px） */
  innerRadius: number
  /** 外圓半徑（px） */
  outerRadius: number
  /** 起始角度（弧度，0 朝正上方，順時針） */
  startAngle: number
  /** 結束角度（弧度） */
  endAngle: number
}

/** 徑向數值軸設定 */
export interface PolarValueScale {
  /**
   * 徑向數值範圍 `[min, max]`：
   * - `'auto'`：自動決定（最小值若大於 0 則從 0 開始；並套用整齊刻度）
   * - `'min'` / `'max'`：貼齊資料的最小或最大值
   * - 數值：自訂固定上下限
   */
  scaleDomain: [number | 'min' | 'auto', number | 'max' | 'auto']
}

// context
export interface PolarPlotExtendContext {
  layout$: Observable<Layout>
  computedData$: Observable<ComputedDatumGrid[][]>
  visibleComputedData$: Observable<ComputedDatumGrid[][]>
  categoryLabels$: Observable<string[]>
  seriesLabels$: Observable<string[]>
  fontSizePx$: Observable<number>
  gridHighlightState$: Observable<import('../../types/PluginParams').HighlightSelection>
  gridHighlight$: Observable<ComputedDatumGrid[]>
  /** 軸層回報外圍標籤所需留白 */
  updateAxisRequiredPadding: (layerName: string, padding: Padding | null, measuredLayout?: Layout) => void
  /** 目前是否以 Radar 為主（決定預設內圓半徑、角度對齊與多邊形網格） */
  isRadarMode$: Observable<boolean>
  /** 目前是否以堆疊模式決定徑向數值範圍（僅 RadialStackedBar 顯示時為 true） */
  isStackedMode$: Observable<boolean>
  /** 是否為 100% 正規化堆疊（供 PolarAxis 預設百分比格式） */
  isNormalizedStack$: Observable<boolean>
  /** 堆疊版面計算結果（供 RadialStackedBar 與 PolarAxis 共用） */
  stackLayout$: Observable<StackLayout>
  /** 實際生效的徑向數值範圍（已套用 auto/nice） */
  valueDomain$: Observable<[number, number]>
  /** 供未堆疊圖層（Radar、RadialBar）使用的徑向數值範圍 */
  unstackedValueDomain$: Observable<[number, number]>
  /** 供堆疊圖層（RadialStackedBar）使用的徑向數值範圍 */
  stackedValueDomain$: Observable<[number, number]>
  /** 計算後的極座標中心、內外半徑與起訖角度 */
  polarGeometry$: Observable<PolarGeometry>
}

// plugin params
export interface PolarPlotPluginParams {
  styles: GraphicStyles
  /** 依模型的完整系列名稱選取資料。'all' 顯示所有系列，空陣列不顯示任何系列，再套用 visibleFilter。 */
  visibleSeries: 'all' | string[]
  visibleFilter: VisibleFilter<'grid'>
  /** 使用第幾份 grid 資料集，預設 0。 */
  datasetIndex: number
  /**
   * 資料圖形（Radar、RadialBar、RadialStackedBar）的繪製方式：'canvas'（預設）或 'svg'。
   * PolarAxis 一律以 svg 繪製。
   */
  graphicRenderer: 'svg' | 'canvas'
  /** 起始角度（弧度），0 朝正上方（12 點鐘方向），順時針增加；預設 0。 */
  startAngle: number
  /** 結束角度（弧度），預設 Math.PI * 2（完整一圈）。 */
  endAngle: number
  /**
   * 內圓半徑占繪圖區短邊一半的比例（0 至 0.95）：
   * - `'auto'`（預設）：Radar 顯示時為 0，僅顯示放射長條時為 0.22
   * - 數值：自訂固定內圓比例
   */
  innerRadius: number | 'auto'
  /** 外圓半徑占繪圖區短邊一半的比例（0.1 至 1），預設 0.8。 */
  outerRadius: number
  /** 徑向數值軸範圍設定。 */
  valueScale: PolarValueScale
  /**
   * 堆疊圖層（RadialStackedBar）與 PolarAxis 是否將每個類別正規化為加總 100%（百分比堆疊）。
   * 負值以絕對值計算比例；PolarAxis 的 tickFormat 為 'auto' 時自動顯示百分比。
   */
  stackNormalize: boolean
  /**
   * 堆疊基準線（與 GridPlot 一致）：
   * - `'none'`（預設）：從 0 開始堆疊
   * - `'expand'`：正規化為 100%（等同 stackNormalize: true）
   * - `'wiggle'`：最小起伏基準線
   * - `'silhouette'`：對稱基準線
   */
  stackOffset: StackOffset
  /**
   * 哪些 series 堆在同一根放射長條：`'all'`（預設）所有 series 堆在一起；
   * `string[][]` 每個陣列為一組並排堆疊。
   */
  stackGroups: StackGroups
}

// all layer params
export interface PolarPlotAllLayerParams {
  PolarAxis: PolarPlotPolarAxisParams
  Radar: PolarPlotRadarParams
  RadialBar: PolarPlotRadialBarParams
  RadialStackedBar: PolarPlotRadialStackedBarParams
}

// -- layer params --

export interface PolarPlotPolarAxisParams extends PositionedAxisTitleParams {
  /**
   * 同心網格線的形狀：
   * - `'auto'`（預設）：Radar 顯示時為多邊形（polygon），否則為同心圓（circle）
   * - `'circle'`：同心圓
   * - `'polygon'`：依類別頂點連線的多邊形
   */
  gridShape: 'auto' | 'circle' | 'polygon'
  /** 是否顯示同心網格線，預設 true。 */
  gridLineVisible: boolean
  /** 是否顯示從圓心向外延伸的放射軸線，預設 true。 */
  spokeLineVisible: boolean
  /** 網格線與放射軸線的顏色類型，預設 'secondary'。 */
  gridLineColorType: ColorType
  /** 網格線虛線樣式（如 `'3, 3'`），`'none'` 為實線，預設 `'none'`。 */
  gridLineDashArray: string
  /** 徑向刻度數量（`'auto'` 預設為 5 格），預設 5。 */
  ticks: number | 'auto'
  /** 是否顯示徑向刻度數值文字，預設 true。 */
  tickTextVisible: boolean
  /** 不建議使用。控制徑向刻度文字。
   * @deprecated 改用 tickTextVisible。 */
  tickVisible: boolean
  /** 徑向刻度數值格式，預設 `'auto'`（百分比堆疊時自動使用百分比格式）。 */
  tickFormat: NumberFormat
  /** 徑向刻度文字顏色類型，預設 `'primary'`。 */
  tickTextColorType: ColorType
  /** 不建議使用。控制徑向刻度文字顏色。
   * @deprecated 改用 tickTextColorType。 */
  tickColorType: ColorType
  /** 徑向刻度文字擺放角度（弧度，0 朝正上方），預設 0。 */
  tickAngle: number
  /** 是否顯示外圍類別標籤，預設 true。 */
  categoryLabelVisible: boolean
  /** 外圍類別標籤文字顏色類型，預設 `'primary'`。 */
  categoryLabelColorType: ColorType
  /** 外圍類別標籤與外圓的間距（px），預設 14。 */
  categoryLabelPadding: number
}

export interface PolarPlotRadarParams {
  /** 雷達折線曲線類型（建議使用封閉曲線如 `'curveLinearClosed'`、`'curveCardinalClosed'`），預設 `'curveLinearClosed'`。 */
  lineCurve: LineCurve
  /** 雷達邊線寬度（px），預設 2。 */
  lineWidth: number
  /** 是否填入多邊形底色，預設 true。 */
  fillVisible: boolean
  /** 多邊形填色透明度（0 至 1），預設 0.2。 */
  fillOpacity: number
  /** 是否顯示各類別頂點圓點，預設 true。 */
  pointVisible: boolean
  /** 頂點圓點半徑（px），預設 4。 */
  pointRadius: number
}

export interface PolarPlotRadialBarParams {
  /** 類別扇區之間的留白角度（弧度），預設 0.06。 */
  padAngle: number
  /** 同類別內各系列長條之間的間距角度（弧度），預設 0.015。 */
  barPadding: number
  /** 弧形長條的圓角半徑（px），預設 3。 */
  cornerRadius: number
  /** 長條邊框顏色類型，預設 `'none'`。 */
  strokeColorType: ColorType
  /** 長條邊框寬度（px），預設 0。 */
  strokeWidth: number
}

export interface PolarPlotRadialStackedBarParams {
  /** 類別扇區之間的留白角度（弧度），預設 0.08。 */
  padAngle: number
  /** 分組堆疊時，同類別內各堆疊之間的間距角度（弧度），預設 0.02。 */
  barPadding: number
  /** 弧形堆疊區段的圓角半徑（px），預設 2。 */
  cornerRadius: number
  /** 堆疊區段邊框顏色類型，預設 `'background'`。 */
  strokeColorType: ColorType
  /** 堆疊區段邊框寬度（px），預設 1。 */
  strokeWidth: number
}

export type PolarPlotDatum = ModelDatumGrid
