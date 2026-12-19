import type { EventData } from '@orbcharts/core'
import { dimOpacity, hasHighlightMember, selectHighlight } from '../../../../../shared/highlight'
import type { ComputedData, ComputedDatumGraphEdge } from '../../types'
import type { NetworkHighlight, NetworkPlotPluginParams } from './types'
import { getEdgeNodeId } from './edgeNodeId'

export function isGraphEdge(target: EventData['target']) {
  return target != null && 'source' in target && 'target' in target
}

export function indexNetwork(data: ComputedData<'graph'>) {
  const nodes = new Map(data.nodes.map(n => [n.id, n]))
  const edges = new Map(data.edges.map(e => [e.id, e]))
  const incident = new Map<string, ComputedDatumGraphEdge[]>()
  for (const edge of data.edges) {
    const source = getEdgeNodeId(edge.source)
    const target = getEdgeNodeId(edge.target)
    for (const id of source === target ? [source] : [source, target]) {
      const list = incident.get(id)
      if (list) list.push(edge)
      else incident.set(id, [edge])
    }
  }
  return { data, nodes, edges, incident }
}

export function selectNetwork(
  index: ReturnType<typeof indexNetwork>,
  { styles, datasetIndex }: NetworkPlotPluginParams,
  hover: EventData | null
): NetworkHighlight {
  const { highlightTarget: mode, highlightDefault: fallback } = styles
  const local = hover?.datasetIndex == null || hover.datasetIndex === datasetIndex
  const target = hover?.target ?? null
  const direct = local && target && hover?.pluginName !== 'Legend' && mode !== 'none'
  const edge = isGraphEdge(target)
  const nodeIds = new Set<string>()
  const edgeIds = new Set<string>()

  if (target && (mode === 'datum' || mode === 'adjacent')) {
    if (local && edge && index.edges.has(target.id)) edgeIds.add(target.id)
    if (local && !edge && index.nodes.has(target.id)) nodeIds.add(target.id)
  } else if (mode !== 'none' && (target || fallback != null)) {
    // 字串預設目標沿用節點、邊各自比對 ID 或名稱的行為。
    const key = mode === 'adjacent' ? 'datum' : mode
    for (const node of selectHighlight(index.data.nodes, key, target, fallback, false).rows) nodeIds.add(node.id)
    for (const link of selectHighlight(index.data.edges, key, target, fallback, false).rows) edgeIds.add(link.id)
  }

  if (mode === 'adjacent') {
    // 先查原始節點的入邊與出邊，再加入端點，避免把鄰居當成下一個起點。
    for (const id of nodeIds) {
      for (const link of index.incident.get(id) ?? []) edgeIds.add(link.id)
    }
    for (const id of edgeIds) {
      const link = index.edges.get(id)!
      nodeIds.add(getEdgeNodeId(link.source))
      nodeIds.add(getEdgeNodeId(link.target))
    }
  }

  return {
    nodeIds, edgeIds, styles,
    directNode: direct && !edge && nodeIds.has(target.id) ? index.nodes.get(target.id)! : null,
    directEdge: direct && edge && edgeIds.has(target.id) ? index.edges.get(target.id)! : null,
    nodes: Array.from(nodeIds, id => index.nodes.get(id)!),
    edges: Array.from(edgeIds, id => index.edges.get(id)!),
    // datum 的跨資料集淡化由 core 處理。adjacent 不讓同 ID 跨資料集命中。
    active: !!(nodeIds.size || edgeIds.size || (mode === 'adjacent' && target && !local))
  }
}

export function nodeOpacity(state: NetworkHighlight | undefined, id: string, base = 1) {
  return !state?.active || state.nodeIds.has(id) ? base : dimOpacity(base, state.styles.unhighlightedOpacity)
}

export function edgeOpacity(state: NetworkHighlight | undefined, id: string, base = 1, increase = 0.4) {
  if (!state?.active || base === 0) return base
  return state.edgeIds.has(id) ? Math.min(1, base + increase) : dimOpacity(base, state.styles.unhighlightedOpacity)
}

export function ribbonOpacity(state: NetworkHighlight | undefined, members: ComputedDatumGraphEdge[], base: number) {
  if (!state?.active || base === 0) return base
  return hasHighlightMember(members, state.edgeIds) ? Math.min(1, base + 0.25) : dimOpacity(base, state.styles.unhighlightedOpacity)
}

export function highlightDuration(state: NetworkHighlight) {
  return state.active ? state.styles.highlightEnterDuration : state.styles.highlightLeaveDuration
}
