import type { Observable } from 'rxjs'
import type { ColorType, ModelDatumGraphNode, ModelDatumGraphEdge } from '@orbcharts/core'

export type HighlightTarget = 'none' | 'datum' | 'series' | 'category' | 'group'

export type PaddingValue = number | `${number}%`

export interface Padding {
  top: number
  right: number
  bottom: number
  left: number
}

export interface PaddingParam {
  top: PaddingValue
  right: PaddingValue
  bottom: PaddingValue
  left: PaddingValue
}

export interface Layout {
  width: number
  height: number
  left: number
  top: number
  right: number
  bottom: number
  rootWidth: number
  rootHeight: number
}

export interface GraphicStyles {
  /** 繪圖區四周留白（像素或百分比字串） */
  padding: PaddingParam
  /** 預設 `'datum'` 依 ID，`'series'` 依系列，`'none'` 關閉高亮。`'category'` 依類別，缺少類別時依 ID。`'group'` 沿用 ID。 */
  highlightTarget: HighlightTarget
  /** 預設高亮項目的 id 或 series 名稱，`null` 表示無預設高亮 */
  highlightDefault: string | null
  /** 未被高亮項目的不透明度上限（0–1），預設 0.3。 */
  unhighlightedOpacity: number
  /** 圖形進場與資料變化的動畫時間（毫秒），預設 500。 */
  transitionDuration: number
  /** 視窗縮放與平移的動畫時間（毫秒），預設 100。 */
  viewportTransitionDuration: number
  /** 進入或切換高亮目標的動畫時間（毫秒），預設 0。 */
  highlightEnterDuration: number
  /** 清除高亮、恢復原透明度的動畫時間（毫秒），預設 200。 */
  highlightLeaveDuration: number
  /** D3 緩動函式名稱 */
  transitionEase: string
}

export type ComputedDatumGraphNode = ModelDatumGraphNode & {
  visible: boolean
}

export type ComputedDatumGraphEdge = ModelDatumGraphEdge & {
  visible: boolean
}

export interface ComputedGraphData {
  nodes: ComputedDatumGraphNode[]
  edges: ComputedDatumGraphEdge[]
}

export type FlowVisibleFilter = (datum: ModelDatumGraphNode | ModelDatumGraphEdge) => boolean | null

export interface FlowPlotExtendContext {
  layout$: Observable<Layout>
  computedData$: Observable<ComputedGraphData>
  visibleComputedData$: Observable<ComputedGraphData>
  fontSizePx$: Observable<number>
  graphHighlightNodes$: Observable<ComputedDatumGraphNode[]>
  graphHighlightEdges$: Observable<ComputedDatumGraphEdge[]>
  NodeMap$: Observable<Map<string, ComputedDatumGraphNode>>
  EdgeMap$: Observable<Map<string, ComputedDatumGraphEdge>>
}

// ---- plugin params ----

export interface FlowPlotPluginParams {
  /** 共用視覺樣式（留白、高亮目標、動畫時間與緩動） */
  styles: GraphicStyles
  /** 過濾要顯示的節點或邊 */
  visibleFilter: FlowVisibleFilter
  /** 當資料為多資料集時，使用第幾個 */
  datasetIndex: number
  /**
   * 資料圖形的繪製方式：`'canvas'`（預設）或 `'svg'`。
   * 支援 canvas 的 Layer：`Sankey`、`Alluvial`。
   */
  graphicRenderer: 'svg' | 'canvas'
}

// ---- layer params ----

export type FlowNodeAlign = 'justify' | 'left' | 'right' | 'center'

export type FlowNodeSort = 'none' | 'value' | 'series'

export type FlowLinkColorMode = 'source' | 'target' | 'gradient' | 'data'

export type FlowLabelPosition = 'auto' | 'inside' | 'outside'

export interface FlowPlotSankeyParams {
  /** 節點水平對齊方式：`'justify'`（左右對齊，預設）、`'left'`、`'right'`、`'center'` */
  nodeAlign: FlowNodeAlign
  /** 同欄節點排序方式：`'none'`（維持 d3-sankey 自動最佳化）、`'value'`（依流量由大到小）、`'series'`（依系列分組） */
  nodeSort: FlowNodeSort
  /** 節點矩形寬度（px） */
  nodeWidth: number
  /** 同欄節點之間的垂直間距（px） */
  nodePadding: number
  /** 節點矩形圓角半徑（px） */
  nodeBorderRadius: number
  /** 節點填色來源（`'data'` 依資料顏色，或 Theme 語意色） */
  nodeColorType: ColorType
  /** 流量帶（link）著色方式：`'gradient'`（來源至目標漸層）、`'source'`（跟隨來源節點）、`'target'`（跟隨目標節點）、`'data'`（跟隨邊自身顏色） */
  linkColorMode: FlowLinkColorMode
  /** 流量帶預設透明度（0–1） */
  linkOpacity: number
  /** 流量帶高亮時的透明度（0–1） */
  linkHighlightOpacity: number
  /** 是否顯示節點名稱標籤 */
  labelVisible: boolean
  /** 標籤與節點邊緣的距離（px） */
  labelOffset: number
  /** 標籤文字顏色類型 */
  labelColorType: ColorType
  /** 標籤位置：`'auto'`（左半靠右、右半靠左，避免裁切）、`'outside'`（外側）、`'inside'`（內側） */
  labelPosition: FlowLabelPosition
  /** d3-sankey 鬆弛迭代次數（越大重疊越少） */
  iterations: number
}

export interface FlowPlotAlluvialParams {
  /** 階段欄對齊方式：`'left'`（依階段由左至右對齊，預設）、`'justify'`、`'right'`、`'center'` */
  nodeAlign: FlowNodeAlign
  /** 同欄節點排序方式：`'value'`（依流量由大到小，預設）、`'series'`、`'none'` */
  nodeSort: FlowNodeSort
  /** 節點柱體寬度（px） */
  nodeWidth: number
  /** 同欄節點之間的垂直間距（px） */
  nodePadding: number
  /** 節點柱體圓角半徑（px） */
  nodeBorderRadius: number
  /** 節點填色來源 */
  nodeColorType: ColorType
  /** 沖積帶（stream）著色方式：`'source'`（預設，維持來源群組色流）、`'target'`、`'gradient'`、`'data'` */
  linkColorMode: FlowLinkColorMode
  /** 沖積帶預設透明度（0–1） */
  linkOpacity: number
  /** 沖積帶高亮時的透明度（0–1） */
  linkHighlightOpacity: number
  /** 是否顯示節點名稱標籤 */
  labelVisible: boolean
  /** 標籤與節點邊緣的距離（px） */
  labelOffset: number
  /** 標籤文字顏色類型 */
  labelColorType: ColorType
  /** 標籤位置：`'auto'`（預設）、`'outside'`、`'inside'` */
  labelPosition: FlowLabelPosition
  /** d3-sankey 鬆弛迭代次數 */
  iterations: number
}

export interface FlowPlotAllLayerParams {
  Sankey: FlowPlotSankeyParams
  Alluvial: FlowPlotAlluvialParams
}
