import {
  combineLatest,
  distinctUntilChanged,
  debounceTime,
  filter,
  map,
  merge,
  takeUntil,
  shareReplay,
  switchMap,
  Subject,
  Observable } from 'rxjs'
import type { ModelData, ModelDatumSeries } from '@orbcharts/core'
import type {
  ComputedData,
  ComputedDatumGraphNode,
  ComputedDatumGraphEdge,
} from '../../types'
import { NetworkPlotPluginParams } from './types'

export const multivariateComputedDataObservable = ({ selectedGraphData$, pluginParams$ }: {
  selectedGraphData$: Observable<ModelData<'graph'>>
  pluginParams$: Observable<NetworkPlotPluginParams>
}): Observable<ComputedData<'graph'>> => {
  // 只依賴會影響資料計算的欄位（visibleFilter），避免 styles（例如 highlightDefault）
  // 之類的樣式更新也觸發整份資料重新計算，造成不必要的重繪與動畫
  const visibleFilter$ = pluginParams$.pipe(
    map(pluginParams => pluginParams.visibleFilter),
    distinctUntilChanged()
  )
  return combineLatest({
    selectedGraphData: selectedGraphData$,
    visibleFilter: visibleFilter$
  }).pipe(
    debounceTime(0),
    map(({ selectedGraphData, visibleFilter }) => {
      const filteredNodes = selectedGraphData.nodes.map((datum, index) => {
        return {
          ...datum,
          visible: visibleFilter ? Boolean(visibleFilter(datum)) : true,
        }
      })
      const NodesMap: Map<string, ComputedDatumGraphNode> = new Map(
        filteredNodes.map(d => [d.id, d])
      )
      const filteredEdges = selectedGraphData.edges.map((datum, index) => {
        const sourceNode = NodesMap.get(datum.source)
        const targetNode = NodesMap.get(datum.target)
        return {
          ...datum,
          visible: Boolean(sourceNode?.visible && targetNode?.visible)
            ? true
            : false
        }
      })
      return {
        nodes: filteredNodes,
        edges: filteredEdges
      }
    })
  )
}

export const categoryLabelsObservable = (
  CategoryNodeMap$: Observable<Map<string, ComputedDatumGraphNode[]>>,
  CategoryEdgeMap$: Observable<Map<string, ComputedDatumGraphEdge[]>>
): Observable<string[]> => {
  return combineLatest({
    CategoryNodeMap: CategoryNodeMap$,
    CategoryEdgeMap: CategoryEdgeMap$
  }).pipe(
    switchMap(async d => d),
    map(data => {
      return [...Array.from(data.CategoryNodeMap.keys()), ...Array.from(data.CategoryEdgeMap.keys())]
    }),
    distinctUntilChanged((a, b) => {
      return JSON.stringify(a) === JSON.stringify(b)
    }),
  )
}

export const NodeMapObservable = (computedData$: Observable<ComputedData<'graph'>>) => {
  return computedData$.pipe(
    map(data => {
      const nodeMap = new Map<string, ComputedDatumGraphNode>()
      data.nodes.forEach(node => {
        nodeMap.set(node.id, node)
      })
      return nodeMap
    }),
  )
}

export const EdgeMapObservable = (computedData$: Observable<ComputedData<'graph'>>) => {
  return computedData$.pipe(
    map(data => {
      const edgeMap = new Map<string, ComputedDatumGraphEdge>()
      data.edges.forEach(edge => {
        edgeMap.set(edge.id, edge)
      })
      return edgeMap
    }),
  )
}

// 所有可見的節點
export const graphVisibleComputedDataObservable = ({ computedData$, NodeMap$ }: {
  computedData$: Observable<ComputedData<'graph'>>
  NodeMap$: Observable<Map<string, ComputedDatumGraphNode>>
}) => {
  return combineLatest({
    computedData: computedData$,
    NodeMap: NodeMap$
  }).pipe(
    switchMap(async d => d),
    map(data => {
      return {
        nodes: data.computedData.nodes.filter(node => node.visible),
        edges: data.computedData.edges
          .filter(edge => edge.visible)
          // 依照節點是否存在篩選
          .filter(edge => {
            return data.NodeMap.has(edge.source) && data.NodeMap.has(edge.target)
          })
      }
    })
  )
}