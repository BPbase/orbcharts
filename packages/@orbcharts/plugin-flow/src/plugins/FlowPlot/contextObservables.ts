import {
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  map
} from 'rxjs'
import type { Observable } from 'rxjs'
import type { ModelDataGraph } from '@orbcharts/core'
import type {
  ComputedDatumGraphEdge,
  ComputedDatumGraphNode,
  ComputedGraphData,
  FlowPlotPluginParams
} from './types'

export const flowComputedDataObservable = ({
  selectedGraphData$,
  pluginParams$
}: {
  selectedGraphData$: Observable<ModelDataGraph>
  pluginParams$: Observable<FlowPlotPluginParams>
}): Observable<ComputedGraphData> => {
  const visibleFilter$ = pluginParams$.pipe(
    map(p => p.visibleFilter),
    distinctUntilChanged()
  )

  return combineLatest({
    selectedGraphData: selectedGraphData$,
    visibleFilter: visibleFilter$
  }).pipe(
    debounceTime(0),
    map(({ selectedGraphData, visibleFilter }) => {
      const nodes: ComputedDatumGraphNode[] = (selectedGraphData?.nodes ?? []).map(datum => ({
        ...datum,
        visible: visibleFilter ? Boolean(visibleFilter(datum)) : true
      }))
      const nodeMap = new Map(nodes.map(n => [n.id, n]))
      const edges: ComputedDatumGraphEdge[] = (selectedGraphData?.edges ?? []).map(datum => {
        const s = nodeMap.get(datum.source)
        const t = nodeMap.get(datum.target)
        const edgeAllowed = visibleFilter ? Boolean(visibleFilter(datum)) : true
        return {
          ...datum,
          visible: Boolean(edgeAllowed && s && t && s.visible && t.visible)
        }
      })
      return { nodes, edges }
    })
  )
}

export const flowNodeMapObservable = (computedData$: Observable<ComputedGraphData>) => {
  return computedData$.pipe(
    map(data => new Map(data.nodes.map(n => [n.id, n])))
  )
}

export const flowEdgeMapObservable = (computedData$: Observable<ComputedGraphData>) => {
  return computedData$.pipe(
    map(data => new Map(data.edges.map(e => [e.id, e])))
  )
}

export const flowVisibleComputedDataObservable = ({
  computedData$,
  NodeMap$
}: {
  computedData$: Observable<ComputedGraphData>
  NodeMap$: Observable<Map<string, ComputedDatumGraphNode>>
}): Observable<ComputedGraphData> => {
  return combineLatest({
    computedData: computedData$,
    NodeMap: NodeMap$
  }).pipe(
    debounceTime(0),
    map(({ computedData, NodeMap }) => ({
      nodes: computedData.nodes.filter(n => n.visible),
      edges: computedData.edges.filter(e => e.visible && NodeMap.has(e.source) && NodeMap.has(e.target))
    }))
  )
}
