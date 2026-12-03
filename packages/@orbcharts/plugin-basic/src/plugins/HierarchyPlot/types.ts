
import { Observable, Subject } from 'rxjs'
import type { ColorType, ModelDatumSeries, EventData } from '@orbcharts/core'
import type { AxisPosition, ContainerPosition, ContainerPositionScaled, Container, GraphicStyles, Layout, VisibleFilter, XYAxis, CategoryAxis } from '../../types/PluginParams'
import type { ComputedData, ComputedDatumTree } from '../../types'

export interface HierarchyPlotExtendContext {
  layout$: Observable<Layout>
  computedData$: Observable<ComputedData<'tree'>>
  fontSizePx$: Observable<number>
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
   * 資料圖形（TreeMap 的方塊與方塊內文字）的繪製方式：'canvas'（預設）或 'svg'。canvas 在資料量大時明顯更流暢。
   * Legend、Tooltip 等一律以 svg 繪製，不受此參數影響。
   * 目前支援 canvas 的 Layer：TreeMap。
   */
  graphicRenderer: 'svg' | 'canvas'
}

// all layer params
export interface HierarchyPlotAllLayerParams {
  TreeMap: HierarchyPlotTreeMapParams
}

// -- layer params --
export interface HierarchyPlotTreeMapParams {
  paddingInner: number
  paddingOuter: number
  labelColorType: ColorType
  squarifyRatio: number
  sort: (a: ComputedDatumTree, b: ComputedDatumTree) => number
}
