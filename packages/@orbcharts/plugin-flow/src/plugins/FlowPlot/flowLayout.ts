import {
  sankey,
  sankeyCenter,
  sankeyJustify,
  sankeyLeft,
  sankeyLinkHorizontal,
  sankeyRight
} from 'd3-sankey'
import type { SankeyGraph, SankeyLink, SankeyNode } from 'd3-sankey'
import type {
  ComputedDatumGraphEdge,
  ComputedDatumGraphNode,
  ComputedGraphData,
  FlowLabelPosition,
  FlowNodeAlign,
  FlowNodeSort,
  FlowPlotAlluvialParams,
  FlowPlotSankeyParams,
  Layout
} from './types'

/**
 * FlowPlot 共用版面計算（基於 d3-sankey，供 Sankey / Alluvial 的 SVG 與 Canvas 版共用）
 * - 自動過濾自環與循環回邊（避免任意有環 graph 資料使 d3-sankey 拋錯）
 * - 計算節點座標、流量帶貝茲路徑、標籤對齊位置與命中判斷
 */

export type FlowLayerParams = FlowPlotSankeyParams | FlowPlotAlluvialParams

interface InternalNode {
  id: string
  series: string
  seriesIndex: number
  orderIndex: number
  datum: ComputedDatumGraphNode
}

interface InternalLink {
  id: string
  source: string
  target: string
  value: number
  edgeDatum: ComputedDatumGraphEdge
}

export interface FlowNodeDatum {
  id: string
  x0: number
  y0: number
  x1: number
  y1: number
  value: number
  depth: number
  datum: ComputedDatumGraphNode
}

export interface FlowLinkDatum {
  id: string
  sourceId: string
  targetId: string
  sourceNode: FlowNodeDatum
  targetNode: FlowNodeDatum
  y0: number
  y1: number
  width: number
  value: number
  path: string
  edgeDatum: ComputedDatumGraphEdge
}

export interface FlowLayoutResult {
  nodes: FlowNodeDatum[]
  links: FlowLinkDatum[]
  maxDepth: number
}

export interface FlowLabelPositionResult {
  x: number
  y: number
  anchor: 'start' | 'end'
}

const ALIGN_MAP: Record<FlowNodeAlign, (node: SankeyNode<InternalNode, InternalLink>, n: number) => number> = {
  justify: sankeyJustify,
  left: sankeyLeft,
  right: sankeyRight,
  center: sankeyCenter
}

/**
 * 過濾自環並以 DFS 偵測移除構成循環的回邊，確保傳入 d3-sankey 的圖必為 DAG。
 */
export function filterAcyclicEdges (
  nodes: ComputedDatumGraphNode[],
  edges: ComputedDatumGraphEdge[]
): ComputedDatumGraphEdge[] {
  const validNodeIds = new Set(nodes.map(n => n.id))
  const adjacency = new Map<string, Set<string>>()
  const result: ComputedDatumGraphEdge[] = []

  const canReach = (start: string, target: string): boolean => {
    if (start === target) return true
    const visited = new Set<string>([start])
    const stack = [start]
    while (stack.length > 0) {
      const curr = stack.pop()!
      const nexts = adjacency.get(curr)
      if (!nexts) continue
      for (const next of nexts) {
        if (next === target) return true
        if (!visited.has(next)) {
          visited.add(next)
          stack.push(next)
        }
      }
    }
    return false
  }

  for (const edge of edges) {
    const value = edge.value ?? 0
    if (value <= 0) continue
    if (!validNodeIds.has(edge.source) || !validNodeIds.has(edge.target)) continue
    if (edge.source === edge.target) continue
    // 若 target 已經能走到 source，加入 source -> target 會形成循環，略過該回邊
    if (canReach(edge.target, edge.source)) continue

    if (!adjacency.has(edge.source)) adjacency.set(edge.source, new Set())
    adjacency.get(edge.source)!.add(edge.target)
    result.push(edge)
  }

  return result
}

/** 計算 Sankey / Alluvial 版面幾何 */
export function computeFlowLayout ({
  layout,
  visibleComputedData,
  layerParams
}: {
  layout: Layout
  visibleComputedData: ComputedGraphData
  layerParams: FlowLayerParams
}): FlowLayoutResult {
  const width = Math.max(0, layout.width)
  const height = Math.max(0, layout.height)

  if (width <= 0 || height <= 0 || !visibleComputedData.nodes.length || !visibleComputedData.edges.length) {
    return { nodes: [], links: [], maxDepth: 0 }
  }

  const acyclicEdges = filterAcyclicEdges(visibleComputedData.nodes, visibleComputedData.edges)
  if (!acyclicEdges.length) {
    return { nodes: [], links: [], maxDepth: 0 }
  }

  // 只保留有連線參與的節點，避免孤立節點佔據高度
  const connectedIds = new Set<string>()
  for (const edge of acyclicEdges) {
    connectedIds.add(edge.source)
    connectedIds.add(edge.target)
  }

  const inputNodes: InternalNode[] = visibleComputedData.nodes
    .filter(n => connectedIds.has(n.id))
    .map((datum, idx) => ({
      id: datum.id,
      series: datum.series,
      seriesIndex: datum.seriesIndex,
      orderIndex: idx,
      datum
    }))

  const inputLinks: InternalLink[] = acyclicEdges.map(edge => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    value: edge.value ?? 1,
    edgeDatum: edge
  }))

  const alignFn = ALIGN_MAP[layerParams.nodeAlign] ?? sankeyJustify
  const nodeSortFn = buildNodeSort(layerParams.nodeSort)

  const generator = sankey<InternalNode, InternalLink>()
    .nodeId(d => d.id)
    .nodeAlign(alignFn)
    .nodeWidth(Math.max(1, layerParams.nodeWidth))
    .nodePadding(Math.max(0, layerParams.nodePadding))
    .iterations(Math.max(0, Math.round(layerParams.iterations)))
    .extent([[0, 0], [width, height]])

  if (nodeSortFn) {
    generator.nodeSort(nodeSortFn)
  } else {
    generator.nodeSort(undefined as any)
  }

  const graph: SankeyGraph<InternalNode, InternalLink> = generator({
    nodes: inputNodes.map(n => ({ ...n })),
    links: inputLinks.map(l => ({ ...l }))
  })

  const nodeMap = new Map<string, FlowNodeDatum>()
  let maxDepth = 0

  const nodes: FlowNodeDatum[] = graph.nodes.map(n => {
    const depth = n.depth ?? 0
    if (depth > maxDepth) maxDepth = depth
    const nodeDatum: FlowNodeDatum = {
      id: n.id,
      x0: n.x0 ?? 0,
      y0: n.y0 ?? 0,
      x1: n.x1 ?? 0,
      y1: n.y1 ?? 0,
      value: n.value ?? 0,
      depth,
      datum: n.datum
    }
    nodeMap.set(n.id, nodeDatum)
    return nodeDatum
  })

  const linkPathGen = sankeyLinkHorizontal<InternalNode, InternalLink>()

  const links: FlowLinkDatum[] = graph.links.map(l => {
    const sNodeObj = l.source as SankeyNode<InternalNode, InternalLink>
    const tNodeObj = l.target as SankeyNode<InternalNode, InternalLink>
    const sourceNode = nodeMap.get(sNodeObj.id)!
    const targetNode = nodeMap.get(tNodeObj.id)!
    return {
      id: l.id,
      sourceId: sNodeObj.id,
      targetId: tNodeObj.id,
      sourceNode,
      targetNode,
      y0: l.y0 ?? 0,
      y1: l.y1 ?? 0,
      width: Math.max(1, l.width ?? 1),
      value: l.value,
      path: linkPathGen(l) ?? '',
      edgeDatum: l.edgeDatum
    }
  })

  return { nodes, links, maxDepth }
}

function buildNodeSort (
  sortMode: FlowNodeSort
): ((a: SankeyNode<InternalNode, InternalLink>, b: SankeyNode<InternalNode, InternalLink>) => number) | null {
  if (sortMode === 'value') {
    return (a, b) => {
      const diff = (b.value ?? 0) - (a.value ?? 0)
      return diff !== 0 ? diff : a.orderIndex - b.orderIndex
    }
  }
  if (sortMode === 'series') {
    return (a, b) => {
      if (a.seriesIndex !== b.seriesIndex) return a.seriesIndex - b.seriesIndex
      const diff = (b.value ?? 0) - (a.value ?? 0)
      return diff !== 0 ? diff : a.orderIndex - b.orderIndex
    }
  }
  return null
}

/** 計算節點標籤的座標與對齊方向（SVG 與 Canvas 共用） */
export function computeFlowLabelPosition (
  node: FlowNodeDatum,
  layoutWidth: number,
  labelOffset: number,
  labelPosition: FlowLabelPosition
): FlowLabelPositionResult {
  const y = (node.y0 + node.y1) / 2
  const isLeftHalf = (node.x0 + node.x1) / 2 < layoutWidth / 2

  if (labelPosition === 'inside') {
    return isLeftHalf
      ? { x: node.x1 + labelOffset, y, anchor: 'start' }
      : { x: node.x0 - labelOffset, y, anchor: 'end' }
  }
  if (labelPosition === 'outside') {
    return isLeftHalf
      ? { x: node.x0 - labelOffset, y, anchor: 'end' }
      : { x: node.x1 + labelOffset, y, anchor: 'start' }
  }
  // 'auto'：左半節點標籤放右側、右半節點標籤放左側，避免貼邊裁切
  return isLeftHalf
    ? { x: node.x1 + labelOffset, y, anchor: 'start' }
    : { x: node.x0 - labelOffset, y, anchor: 'end' }
}

/** 建構流量帶事件的目標物件（讓 Tooltip 顯示「來源 → 目標」與流量值） */
export function createFlowLinkEventTarget (link: FlowLinkDatum): ComputedDatumGraphEdge {
  const edge = link.edgeDatum
  const hasCustomName = edge.name && edge.name !== edge.id
  return {
    ...edge,
    name: hasCustomName ? edge.name : `${link.sourceNode.datum.name} → ${link.targetNode.datum.name}`,
    value: link.value
  }
}

/** 判斷滑鼠座標（繪圖區局部座標）是否命中任一節點 */
export function hitTestFlowNode (
  nodes: FlowNodeDatum[],
  localX: number,
  localY: number
): FlowNodeDatum | null {
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i]
    if (localX >= n.x0 && localX <= n.x1 && localY >= n.y0 && localY <= n.y1) {
      return n
    }
  }
  return null
}
