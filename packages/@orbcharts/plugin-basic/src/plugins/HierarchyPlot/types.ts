
import { Observable } from 'rxjs'
import type { ColorType } from '@orbcharts/core'
import type { GraphicStyles, Layout, VisibleFilter } from '../../types/PluginParams'
import type { ComputedData, ComputedDatumTree } from '../../types'

export interface HierarchyPlotExtendContext {
  layout$: Observable<Layout>
  computedData$: Observable<ComputedData<'tree'>>
  fontSizePx$: Observable<number>
  treeHighlightState$: Observable<import('../../types/PluginParams').HighlightSelection>
  treeHighlight$: Observable<ComputedDatumTree[]>
  categoryLabels$: Observable<string[]>
  CategoryDataMap$: Observable<Map<string, ComputedDatumTree[]>>
  visibleComputedData$: Observable<ComputedData<'tree'>>
}

// plugin params
export interface HierarchyPlotPluginParams {
  styles: GraphicStyles
  visibleFilter: VisibleFilter<'grid'>
  datasetIndex: number
  /**
   * 資料圖形（Treemap、Sunburst、Icicle、Tree、CirclePack、ForceTree）的繪製方式：'canvas'（預設）或 'svg'。canvas 在資料量大時明顯更流暢。
   * Legend、Tooltip 等一律以 svg 繪製，不受此參數影響。
   * 目前支援 canvas 的 Layer：Treemap、Sunburst、Icicle、Tree、CirclePack、ForceTree。
   */
  graphicRenderer: 'svg' | 'canvas'
}

// all layer params
export interface HierarchyPlotAllLayerParams {
  Treemap: HierarchyPlotTreemapParams
  Sunburst: HierarchyPlotSunburstParams
  Icicle: HierarchyPlotIcicleParams
  Tree: HierarchyPlotTreeParams
  CirclePack: HierarchyPlotCirclePackParams
  ForceTree: HierarchyPlotForceTreeParams
}

// -- layer params --
export interface HierarchyPlotTreemapParams {
  /** 同層矩形之間的內距（像素） */
  paddingInner: number
  /** 父矩形與其子矩形之間的外距（像素） */
  paddingOuter: number
  /** 矩形內標籤文字顏色 */
  labelColorType: ColorType
  /** 矩形長寬比偏好值（預設為黃金比例 1.618034） */
  squarifyRatio: number
  /** 同層節點的排序函式（預設依數值由大到小） */
  sort: (a: ComputedDatumTree, b: ComputedDatumTree) => number
  /** 是否啟用下鑽互動：點擊群組矩形進入該子層，點擊上方麵包屑可返回上層 */
  drilldown: boolean
}

export interface HierarchyPlotSunburstParams {
  /** 外半徑佔繪圖區較短邊一半的比例（0 ~ 1） */
  outerRadius: number
  /** 中心內半徑佔繪圖區較短邊一半的比例（0 ~ 1） */
  innerRadius: number
  /** 相鄰扇區之間的角度間距（弧度） */
  padAngle: number
  /** 扇區圓角半徑（像素） */
  cornerRadius: number
  /** 扇區邊框顏色 */
  strokeColorType: ColorType
  /** 扇區邊框寬度（像素） */
  strokeWidth: number
  /** 是否顯示扇區內標籤文字 */
  labelVisible: boolean
  /** 扇區內標籤文字顏色 */
  labelColorType: ColorType
  /** 同層節點的排序函式（預設依數值由大到小） */
  sort: (a: ComputedDatumTree, b: ComputedDatumTree) => number
}

export interface HierarchyPlotIcicleParams {
  /** 階層展開方向：'left-right'（由左至右）或 'top-bottom'（由上至下） */
  direction: 'left-right' | 'top-bottom'
  /** 相鄰區塊之間的間距（像素） */
  padding: number
  /** 區塊圓角半徑（像素） */
  cornerRadius: number
  /** 是否顯示區塊內標籤文字 */
  labelVisible: boolean
  /** 區塊內標籤文字顏色 */
  labelColorType: ColorType
  /** 同層節點的排序函式（預設依數值由大到小） */
  sort: (a: ComputedDatumTree, b: ComputedDatumTree) => number
}

export interface HierarchyPlotTreeParams {
  /** 樹狀版面方向：'horizontal'（水平）、'vertical'（垂直）或 'radial'（放射狀） */
  layout: 'horizontal' | 'vertical' | 'radial'
  /** 節點圓點半徑（像素） */
  nodeRadius: number
  /** 節點圓點外框顏色 */
  nodeStrokeColorType: ColorType
  /** 節點圓點外框寬度（像素） */
  nodeStrokeWidth: number
  /** 節點連線顏色 */
  linkColorType: ColorType
  /** 節點連線寬度（像素） */
  linkWidth: number
  /** 節點連線透明度（0 ~ 1） */
  linkOpacity: number
  /** 是否顯示節點標籤文字 */
  labelVisible: boolean
  /** 節點標籤文字顏色 */
  labelColorType: ColorType
  /** 標籤與節點圓心之間的額外間距（像素） */
  labelOffset: number
  /** 同層節點的排序函式（預設依數值由大到小） */
  sort: (a: ComputedDatumTree, b: ComputedDatumTree) => number
}

export interface HierarchyPlotCirclePackParams {
  /** 同層圓形之間的間距（像素） */
  padding: number
  /** 是否啟用點擊縮放互動（預設 true）：點擊群組圓放大進入子層，點擊焦點圓或上方麵包屑可返回上層 */
  zoomable: boolean
  /** 圓形邊框顏色 */
  strokeColorType: ColorType
  /** 圓形邊框寬度（像素） */
  strokeWidth: number
  /** 是否顯示圓內標籤文字 */
  labelVisible: boolean
  /** 葉節點圓內標籤文字顏色 */
  labelColorType: ColorType
  /** 同層節點的排序函式（預設依數值由大到小） */
  sort: (a: ComputedDatumTree, b: ComputedDatumTree) => number
}

export interface HierarchyPlotForceTreeParams {
  /** 節點圓點半徑（像素）；收合中的節點畫成空心圈 */
  nodeRadius: number
  /** 節點圓點外框顏色 */
  nodeStrokeColorType: ColorType
  /** 節點圓點外框寬度（像素） */
  nodeStrokeWidth: number
  /** 節點連線顏色 */
  linkColorType: ColorType
  /** 節點連線寬度（像素） */
  linkWidth: number
  /** 節點連線透明度（0 ~ 1） */
  linkOpacity: number
  /** 是否顯示節點標籤文字 */
  labelVisible: boolean
  /** 節點標籤文字顏色 */
  labelColorType: ColorType
  /** 標籤與節點圓心之間的額外間距（像素） */
  labelOffset: number
  /** 是否可以點擊有子節點的節點收合或展開子節點 */
  collapsible: boolean
  /** 一開始展開到第幾層：'all'（預設）全部展開；0 只顯示根節點、1 顯示到第一層子節點，更深的父節點都先收合 */
  expandDepth: number | 'all'
  force: {
    /** 連線的長度（像素） */
    linkDistance: number
    /** 節點之間的斥力（forceManyBody 的強度，負值為互斥） */
    chargeStrength: number
    /** 速度衰減 */
    velocityDecay: number
    /** 節點之間的間距（像素） */
    collisionSpacing: number
  }
}
