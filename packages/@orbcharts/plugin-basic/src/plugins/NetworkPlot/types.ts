
import { Observable } from 'rxjs'
import type { ColorType } from '@orbcharts/core'
import type { GraphicStyles, HighlightTarget, Layout, VisibleFilter } from '../../types/PluginParams'
import type { ComputedData, ComputedDatumGraphNode, ComputedDatumGraphEdge } from '../../types'

export interface ForceNodeSnapshot {
  id: string
  series: string
  color: string
  x: number
  y: number
  radius: number
}

export interface ForceSceneState {
  nodes: ForceNodeSnapshot[]
  transform: { x: number; y: number; k: number }
}

export interface NetworkPlotStyles extends Omit<GraphicStyles, 'highlightTarget'> {
  /** adjacent（預設）選取節點與一階鄰居及直接連線，或一條邊與兩端節點。datum 只選單筆，series 選同系列，category 選同類別，none 關閉強調。 */
  highlightTarget: HighlightTarget | 'adjacent'
  /** 移出後依 ID 或名稱選取節點與邊，series 或 category 模式則依該維度名稱選取。null 表示清除。 */
  highlightDefault: string | null
}

export interface NetworkHighlight {
  nodes: ComputedDatumGraphNode[]
  edges: ComputedDatumGraphEdge[]
  nodeIds: ReadonlySet<string>
  edgeIds: ReadonlySet<string>
  directNode: ComputedDatumGraphNode | null
  directEdge: ComputedDatumGraphEdge | null
  active: boolean
  styles: NetworkPlotStyles
}

export interface NetworkPlotExtendContext {
  graphHighlight$: Observable<NetworkHighlight>
  layout$: Observable<Layout>
  computedData$: Observable<ComputedData<'graph'>>
  fontSizePx$: Observable<number>
  graphHighlightNodes$: Observable<ComputedDatumGraphNode[]>
  graphHighlightEdges$: Observable<ComputedDatumGraphEdge[]>
  categoryLabels$: Observable<string[]>
  CategoryNodeMap$: Observable<Map<string, ComputedDatumGraphNode[]>>
  CategoryEdgeMap$: Observable<Map<string, ComputedDatumGraphEdge[]>>
  NodeMap$: Observable<Map<string, ComputedDatumGraphNode>>
  EdgeMap$: Observable<Map<string, ComputedDatumGraphEdge>>
  visibleComputedData$: Observable<ComputedData<'graph'>>
  /** 力導向圖層發布的即時節點座標與縮放變形，供 GroupHull 同步繪製 */
  forceScene$: Observable<ForceSceneState>
  publishForceScene: (scene: ForceSceneState) => void
  /** 同群節點聚集力道（0 表示關閉；由 GroupHull 依參數回報） */
  groupClusterStrength$: Observable<number>
  setGroupClusterStrength: (strength: number) => void
}

// plugin params
export interface NetworkPlotPluginParams {
  styles: NetworkPlotStyles
  visibleFilter: VisibleFilter<'grid'>
  datasetIndex: number
  /**
   * 資料圖形（節點、連線、箭頭、弦與弧線及其文字）的繪製方式：'canvas'（預設）或 'svg'。canvas 在節點與連線數量多時明顯更流暢。
   * 模擬、拖曳、縮放、highlight 與事件在兩種方式下行為相同。
   * canvas 繪製時，styleFn 回傳的 inline style 只支援部分屬性（如 fill、stroke、stroke-width、stroke-dasharray、opacity、font-size、font-weight）。
   * 目前支援 canvas 的 Layer：ForceDirected、ForceDirectedBubble、Chord、ArcDiagram。
   */
  graphicRenderer: 'svg' | 'canvas'
}

// all layer params
export interface NetworkPlotAllLayerParams {
  ForceDirected: ForceDirectedParams
  ForceDirectedBubble: ForceDirectedBubbleParams
  Chord: NetworkPlotChordParams
  ArcDiagram: NetworkPlotArcDiagramParams
  GroupHull: NetworkPlotGroupHullParams
}

/** 力導向網路的版面模式：'force'（一般力導向）、'radial'（放射分層）或 'circular'（環形排列） */
export type NetworkForceLayout = 'force' | 'radial' | 'circular'

// -- layer params --
export interface ForceDirectedParams {
  /** 力導向版面模式：'force'（預設力導向）、'radial'（依分群或焦點距離的放射分層）、'circular'（環形排列） */
  layout: NetworkForceLayout
  /** 自我中心焦點節點的 id 或 name；設為 null 表示無指定焦點 */
  focusNode: string | null
  point: {
    radius: number
    fillColorType: ColorType
    strokeColorType: ColorType
    strokeWidth: number
    styleFn: (node: ComputedDatumGraphNode) => string
  }
  pointLabel: {
    colorType: ColorType
    sizeFixed: boolean
    styleFn: (node: ComputedDatumGraphNode) => string
  }
  arrow: {
    colorType: ColorType
    strokeWidth: number
    pointerWidth: number
    pointerHeight: number
    styleFn: (edge: ComputedDatumGraphEdge) => string
  }
  arrowLabel: {
    colorType: ColorType
    sizeFixed: boolean
    styleFn: (edge: ComputedDatumGraphEdge) => string
  }
  force: {
    nodeStrength: number // 泡泡引力
    linkDistance: number // 距離
    velocityDecay: number // 衰減數
    alphaDecay: number // 衰減數
  }
  zoomable: boolean
  transform: {
    x: number
    y: number
    scale: number
  }
  scaleExtent: {
    min: number
    max: number
  }
}

export interface ForceDirectedBubbleParams {
  /** 力導向版面模式：'force'（預設力導向）、'radial'（依分群或焦點距離的放射分層）、'circular'（環形排列） */
  layout: NetworkForceLayout
  /** 自我中心焦點節點的 id 或 name；設為 null 表示無指定焦點 */
  focusNode: string | null
  bubble: {
    radiusMin: number // 對應value最小值
    radiusMax: number // 對應value最大值
    /** area 按面積映射數值，radius 按半徑映射數值。 */
    sizeScaleType: 'area' | 'radius'
    fillColorType: ColorType
    strokeColorType: ColorType
    strokeWidth: number
    styleFn: (node: ComputedDatumGraphNode) => string
  }
  bubbleLabel: {
    fillRate: number
    lineHeight: number
    maxLineLength: number
    wordBreakAll: boolean
    colorType: ColorType
    styleFn: (node: ComputedDatumGraphNode) => string
  }
  arrow: {
    colorType: ColorType
    strokeWidthMin: number // 對應value最小值
    strokeWidthMax: number // 對應value最大值
    pointerWidth: number
    pointerHeight: number
    styleFn: (edge: ComputedDatumGraphEdge) => string
  }
  arrowLabel: {
    colorType: ColorType
    sizeFixed: boolean
    styleFn: (edge: ComputedDatumGraphEdge) => string
  }
  force: {
    nodeStrength: number // 泡泡引力
    linkDistance: number // 距離
    velocityDecay: number // 衰減數
    alphaDecay: number // 衰減數
  }
  zoomable: boolean
  transform: {
    x: number
    y: number
    scale: number
  }
  scaleExtent: {
    min: number
    max: number
  }
}

export interface NetworkPlotChordParams {
  /** 外半徑佔繪圖區較短邊一半的比例（0 ~ 1） */
  outerRadius: number
  /** 內半徑佔繪圖區較短邊一半的比例（0 ~ 1） */
  innerRadius: number
  /** 相鄰節點弧段之間的角度間距（弧度） */
  padAngle: number
  /** 弦帶（ribbon）透明度（0 ~ 1） */
  ribbonOpacity: number
  /** 外環弧段與弦帶的邊框顏色 */
  strokeColorType: ColorType
  /** 外環弧段的邊框寬度（像素） */
  strokeWidth: number
  /** 是否顯示外圍節點名稱標籤 */
  labelVisible: boolean
  /** 外圍節點名稱標籤顏色 */
  labelColorType: ColorType
  /** 節點標籤與外環之間的間距（像素） */
  labelOffset: number
}

export interface NetworkPlotArcDiagramParams {
  /** 節點排列方向：'horizontal'（水平排列，弧線在上方）或 'vertical'（垂直排列，弧線在右側） */
  direction: 'horizontal' | 'vertical'
  /** 節點排序方式：'series'（依分群）、'degree'（依連線數由高至低）、'value'（依數值由高至低）或 'none'（原始順序） */
  sortBy: 'none' | 'series' | 'degree' | 'value'
  /** 節點圓點半徑（像素） */
  nodeRadius: number
  /** 節點圓點外框顏色 */
  nodeStrokeColorType: ColorType
  /** 節點圓點外框寬度（像素） */
  nodeStrokeWidth: number
  /** 弧線顏色（'data' 表示依起點節點顏色） */
  arcColorType: ColorType
  /** 弧線最小線寬（像素） */
  arcWidthMin: number
  /** 弧線最大線寬（像素） */
  arcWidthMax: number
  /** 弧線透明度（0 ~ 1） */
  arcOpacity: number
  /** 是否顯示節點標籤文字 */
  labelVisible: boolean
  /** 節點標籤文字顏色 */
  labelColorType: ColorType
  /** 節點標籤與圓心之間的額外間距（像素） */
  labelOffset: number
}

export interface NetworkPlotGroupHullParams {
  /** 凸包外框距離節點邊緣的額外留白（像素），預設 16。 */
  padding: number
  /** 凸包區域填色透明度（0 至 1），預設 0.14。 */
  fillOpacity: number
  /** 凸包外框線寬（像素），預設 1.5。 */
  strokeWidth: number
  /** 凸包外框虛線樣式（如 `'4, 3'`），`'none'` 為實線，預設 `'4, 3'`。 */
  strokeDashArray: string
  /** 同群節點向群組中心聚集的力道（0 至 1），0 表示不額外施加分群力；預設 0.32。 */
  clusterStrength: number
  /** 是否在各群組外框上方顯示 series 名稱，預設 true。 */
  labelVisible: boolean
  /** 群組標籤文字顏色類型（`'data'` 採用該群組色票），預設 `'data'`。 */
  labelColorType: ColorType
}
