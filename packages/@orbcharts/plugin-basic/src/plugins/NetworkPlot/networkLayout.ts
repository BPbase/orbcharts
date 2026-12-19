import * as d3 from 'd3'
import type { ComputedData, ComputedDatumGraphNode, ComputedDatumGraphEdge } from '../../types/ComputedData'
import type { Layout } from '../../types/PluginParams'
import type {
  NetworkForceLayout,
  NetworkPlotChordParams,
  NetworkPlotArcDiagramParams
} from './types'
import { getEdgeNodeId } from './edgeNodeId'
import { computeSeriesClusterCenters } from './hullLayout'

/**
 * NetworkPlot 共用版面計算模組（純函式，供 SVG / Canvas 版共用並支援單元測試）
 * - 力導向的 radial / circular / focusNode 分層與目標位置計算
 * - Chord（弦圖）矩陣建構、d3.chord 版面與極座標命中判斷
 * - ArcDiagram（弧線圖）節點排序、座標與弧線幾何計算
 */

export interface ChordGroupDatum {
  index: number
  id: string
  startAngle: number
  endAngle: number
  value: number
  datum: ComputedDatumGraphNode
}

export interface ChordRibbonDatum {
  id: string
  sourceIndex: number
  targetIndex: number
  chord: d3.Chord
  sourceNode: ComputedDatumGraphNode
  targetNode: ComputedDatumGraphNode
  value: number
  edgeDatum: ComputedDatumGraphEdge | null
  members: ComputedDatumGraphEdge[]
}

export interface ChordLayoutResult {
  cx: number
  cy: number
  innerRadiusPx: number
  outerRadiusPx: number
  groups: ChordGroupDatum[]
  ribbons: ChordRibbonDatum[]
}

export interface ArcDiagramNodeDatum {
  id: string
  index: number
  x: number
  y: number
  degree: number
  datum: ComputedDatumGraphNode
}

export interface ArcDiagramEdgeDatum {
  id: string
  source: ArcDiagramNodeDatum
  target: ArcDiagramNodeDatum
  strokeWidth: number
  rx: number
  ry: number
  datum: ComputedDatumGraphEdge
}

export interface ArcDiagramLayoutResult {
  direction: NetworkPlotArcDiagramParams['direction']
  baseline: number
  nodes: ArcDiagramNodeDatum[]
  edges: ArcDiagramEdgeDatum[]
}

/** 預估文字寬度（純函式，確保 SVG / Canvas 留白一致） */
export function estimateNetworkTextWidth (text: string, fontSizePx: number): number {
  let units = 0
  for (let i = 0; i < text.length; i++) {
    units += text.charCodeAt(i) > 0x2e80 ? 1 : 0.6
  }
  return units * fontSizePx
}

/**
 * 以無向 BFS 計算所有節點距離焦點節點的跳數（hop distance）
 * 焦點節點為 0、直接相鄰為 1、不連通節點回傳 null
 */
export function computeHopDistances (
  nodes: ComputedDatumGraphNode[],
  edges: ComputedDatumGraphEdge[],
  focusNodeKey: string
): { focusId: string | null, distances: Map<string, number>, maxDistance: number } {
  const focus = nodes.find(n => n.id === focusNodeKey || n.name === focusNodeKey)
  if (!focus) {
    return { focusId: null, distances: new Map(), maxDistance: 0 }
  }

  const adj = new Map<string, Set<string>>()
  for (const n of nodes) {
    adj.set(n.id, new Set())
  }
  for (const e of edges) {
    const s = getEdgeNodeId(e.source)
    const t = getEdgeNodeId(e.target)
    if (adj.has(s) && adj.has(t)) {
      adj.get(s)!.add(t)
      adj.get(t)!.add(s)
    }
  }

  const distances = new Map<string, number>([[focus.id, 0]])
  const queue: string[] = [focus.id]
  let maxDistance = 0

  while (queue.length > 0) {
    const current = queue.shift()!
    const dist = distances.get(current)!
    for (const neighbor of adj.get(current) ?? []) {
      if (!distances.has(neighbor)) {
        const nextDist = dist + 1
        distances.set(neighbor, nextDist)
        if (nextDist > maxDistance) maxDistance = nextDist
        queue.push(neighbor)
      }
    }
  }

  return { focusId: focus.id, distances, maxDistance }
}

/**
 * 計算節點環形排列（circular）的目標座標（依 series 分群排序讓同群節點相鄰）
 */
export function computeCircularTargets (
  nodes: ComputedDatumGraphNode[],
  layout: Layout,
  radiusRatio: number = 0.38
): Map<string, { x: number, y: number, angle: number }> {
  const cx = layout.width / 2
  const cy = layout.height / 2
  const radius = Math.max(40, Math.min(layout.width, layout.height) * radiusRatio)

  // 依 series 順序群聚排列，同 series 維持原本順序
  const seriesOrder: string[] = []
  const seen = new Set<string>()
  for (const n of nodes) {
    if (!seen.has(n.series)) {
      seen.add(n.series)
      seriesOrder.push(n.series)
    }
  }
  const ordered = [...nodes].sort((a, b) => {
    const sa = seriesOrder.indexOf(a.series)
    const sb = seriesOrder.indexOf(b.series)
    if (sa !== sb) return sa - sb
    return a.index - b.index
  })

  const map = new Map<string, { x: number, y: number, angle: number }>()
  const count = Math.max(1, ordered.length)
  ordered.forEach((node, i) => {
    const angle = (i / count) * Math.PI * 2 - Math.PI / 2
    map.set(node.id, {
      x: cx + Math.cos(angle) * radius,
      y: cy + Math.sin(angle) * radius,
      angle
    })
  })
  return map
}

/**
 * 計算放射分層（radial）每個節點的目標半徑與各環均勻角度目標位置：
 * - 有指定 focusNode 時：依與焦點節點的 BFS 跳數由內而外分層（焦點在中心 0）
 * - 無 focusNode 時：依 series 分群分配到不同同心環（單一 series 則依節點度數由高至低由內而外）
 */
export function computeRadialRadii (
  nodes: ComputedDatumGraphNode[],
  edges: ComputedDatumGraphEdge[],
  layout: Layout,
  focusNode: string | null
): {
  focusId: string | null
  radii: Map<string, number>
  targets: Map<string, { x: number, y: number }>
} {
  const cx = layout.width / 2
  const cy = layout.height / 2
  const maxRadius = Math.max(60, Math.min(layout.width, layout.height) * 0.4)
  const radii = new Map<string, number>()

  const buildTargets = (focusId: string | null): {
    focusId: string | null
    radii: Map<string, number>
    targets: Map<string, { x: number, y: number }>
  } => {
    const targets = new Map<string, { x: number, y: number }>()
    const ringMap = new Map<number, ComputedDatumGraphNode[]>()

    for (const n of nodes) {
      const r = radii.get(n.id) ?? 0
      const key = Math.round(r * 10)
      if (!ringMap.has(key)) ringMap.set(key, [])
      ringMap.get(key)!.push(n)
    }

    const sortedKeys = Array.from(ringMap.keys()).sort((a, b) => a - b)
    sortedKeys.forEach((key, ringIdx) => {
      const ringNodes = ringMap.get(key)!
      const r = key / 10
      if (r <= 0.01) {
        for (const n of ringNodes) {
          targets.set(n.id, { x: cx, y: cy })
        }
        return
      }
      // 環與環之間交錯半步角，避免同方向節點重疊在同條射線上
      const angleOffset = -Math.PI / 2 + (ringIdx % 2 === 1 ? Math.PI / ringNodes.length : 0)
      ringNodes.forEach((n, i) => {
        const angle = angleOffset + (i / ringNodes.length) * Math.PI * 2
        targets.set(n.id, {
          x: cx + Math.cos(angle) * r,
          y: cy + Math.sin(angle) * r
        })
      })
    })

    return { focusId, radii, targets }
  }

  if (focusNode) {
    const { focusId, distances, maxDistance } = computeHopDistances(nodes, edges, focusNode)
    if (focusId) {
      const hasUnreachable = nodes.some(n => !distances.has(n.id))
      const totalRings = Math.max(1, maxDistance + (hasUnreachable ? 1 : 0))
      for (const n of nodes) {
        const dist = distances.get(n.id)
        const ring = dist != null ? dist : totalRings
        radii.set(n.id, (ring / totalRings) * maxRadius)
      }
      return buildTargets(focusId)
    }
  }

  const seriesList: string[] = []
  const seen = new Set<string>()
  for (const n of nodes) {
    if (!seen.has(n.series)) {
      seen.add(n.series)
      seriesList.push(n.series)
    }
  }

  if (seriesList.length > 1) {
    // 依 series 出現順序分配至同心環（第一群較靠近內側）
    const total = seriesList.length
    for (const n of nodes) {
      const idx = seriesList.indexOf(n.series)
      const ratio = total === 1 ? 0.5 : 0.4 + (idx / (total - 1)) * 0.55
      radii.set(n.id, ratio * maxRadius)
    }
    return buildTargets(null)
  }

  // 單一 series 時依連線度數（高連線者靠近中心）分層
  const degreeMap = new Map<string, number>()
  for (const n of nodes) degreeMap.set(n.id, 0)
  for (const e of edges) {
    const s = getEdgeNodeId(e.source)
    const t = getEdgeNodeId(e.target)
    degreeMap.set(s, (degreeMap.get(s) ?? 0) + 1)
    degreeMap.set(t, (degreeMap.get(t) ?? 0) + 1)
  }
  const maxDeg = Math.max(1, ...Array.from(degreeMap.values()))
  for (const n of nodes) {
    const deg = degreeMap.get(n.id) ?? 0
    const ratio = 1 - (deg / maxDeg) * 0.75
    radii.set(n.id, ratio * maxRadius)
  }
  return buildTargets(null)
}

/** Seed only new nodes, before D3 assigns positions around the local origin. */
export function seedNetworkPositions (
  nodes: (ComputedDatumGraphNode & d3.SimulationNodeDatum)[],
  edges: ComputedDatumGraphEdge[], layout: Layout, mode: NetworkForceLayout,
  focusNode: string | null, clusterStrength: number
) {
  if (!nodes.some(n => !Number.isFinite(n.x) || !Number.isFinite(n.y))) return
  const targets = mode === 'circular' ? computeCircularTargets(nodes, layout)
    : mode === 'radial' || focusNode ? computeRadialRadii(nodes, edges, layout, focusNode).targets : undefined
  const centers = clusterStrength > 0 ? computeSeriesClusterCenters(nodes, layout) : undefined
  nodes.forEach((node, i) => {
    if (Number.isFinite(node.x) && Number.isFinite(node.y)) return
    const target = targets?.get(node.id)
    const center = centers?.get(node.series)
    const angle = i * Math.PI * (3 - Math.sqrt(5))
    const spread = Math.min(10 * Math.sqrt(i + 0.5), Math.min(layout.width, layout.height) * 0.22)
    node.x = target?.x ?? (center?.x ?? layout.width / 2) + spread * Math.cos(angle)
    node.y = target?.y ?? (center?.y ?? layout.height / 2) + spread * Math.sin(angle)
  })
}

/**
 * 套用 layout 與 focusNode 的力場至既有的 d3.forceSimulation（SVG 與 Canvas 共用）：
 * - layout === 'force' 且 focusNode == null 時完全維持原本預設力場，確保既有視覺基準圖零差異
 */
export function applyForceLayoutForces<N extends d3.SimulationNodeDatum> (
  simulation: d3.Simulation<N, undefined>,
  {
    nodes,
    edges,
    layout,
    layoutMode,
    focusNode,
    clusterStrength = 0
  }: {
    nodes: ComputedDatumGraphNode[]
    edges: ComputedDatumGraphEdge[]
    layout: Layout
    layoutMode: NetworkForceLayout
    focusNode: string | null
    clusterStrength?: number
  }
) {
  const cx = layout.width / 2
  const cy = layout.height / 2

  // 清除前一次可能套用的版面力場
  simulation.force('radial', null)
  simulation.force('layoutX', null)
  simulation.force('layoutY', null)
  simulation.force('clusterX', null)
  simulation.force('clusterY', null)

  if (layoutMode === 'force' && !focusNode) {
    if (clusterStrength > 0) {
      const centers = computeSeriesClusterCenters(nodes, layout)
      if (centers.size > 1) {
        simulation.force('center', null)
        simulation.force(
          'clusterX',
          d3.forceX<any>(d => centers.get(d.series)?.x ?? cx).strength(clusterStrength)
        )
        simulation.force(
          'clusterY',
          d3.forceY<any>(d => centers.get(d.series)?.y ?? cy).strength(clusterStrength)
        )
        const linkForce = simulation.force<d3.ForceLink<any, any>>('link')
        if (linkForce) {
          const seriesById = new Map(nodes.map(n => [n.id, n.series]))
          linkForce.strength((link: any) => {
            const s = typeof link.source === 'object' ? link.source.series : seriesById.get(String(link.source))
            const t = typeof link.target === 'object' ? link.target.series : seriesById.get(String(link.target))
            return s && t && s === t ? 0.55 : 0.08
          })
        }
      }
    } else if (!simulation.force('center')) {
      simulation.force('center', d3.forceCenter(cx, cy))
    }
    return
  }

  if (layoutMode === 'circular') {
    const targets = computeCircularTargets(nodes, layout)
    // 環形版面：強位置引力讓節點收斂在圓周上，減弱連線拉力避免把圓拉變形
    const linkForce = simulation.force<d3.ForceLink<any, any>>('link')
    if (linkForce) {
      linkForce.strength(0.05)
    }
    simulation.force('charge', d3.forceManyBody().strength(-30))
    simulation.force('center', null)
    simulation.force(
      'layoutX',
      d3.forceX<any>(d => targets.get(d.id)?.x ?? cx).strength(0.85)
    )
    simulation.force(
      'layoutY',
      d3.forceY<any>(d => targets.get(d.id)?.y ?? cy).strength(0.85)
    )
    return
  }

  // radial 模式，或 force 模式但指定了 focusNode（自我中心網路）
  const { focusId, radii, targets } = computeRadialRadii(nodes, edges, layout, focusNode)
  simulation.force('center', null)
  simulation.force(
    'radial',
    d3.forceRadial<any>(d => radii.get(d.id) ?? 0, cx, cy)
      .strength(d => (focusId && d.id === focusId ? 1 : 0.8))
  )
  // 以溫和的角度目標力引導各環節點均勻散佈 360°，同時將焦點節點穩固定於畫布正中央
  simulation.force(
    'layoutX',
    d3.forceX<any>(d => targets.get(d.id)?.x ?? cx)
      .strength(d => (focusId && d.id === focusId ? 1 : 0.25))
  )
  simulation.force(
    'layoutY',
    d3.forceY<any>(d => targets.get(d.id)?.y ?? cy)
      .strength(d => (focusId && d.id === focusId ? 1 : 0.25))
  )
}

/**
 * Chord（弦圖）版面計算（基於 d3.chord）：
 * 將有向／無向邊的流量對稱累加至鄰接矩陣，確保只作為目標（target）的節點也能在圓環上佔有對應比例的弧段。
 */
export function computeChordLayout ({
  layout,
  visibleComputedData,
  layerParams
}: {
  layout: Layout
  visibleComputedData: ComputedData<'graph'>
  layerParams: NetworkPlotChordParams
}): ChordLayoutResult {
  const cx = layout.width / 2
  const cy = layout.height / 2
  const maxRadius = Math.max(0, Math.min(layout.width, layout.height) / 2)
  const outerRadiusPx = maxRadius * Math.max(0.05, Math.min(1, layerParams.outerRadius))
  const innerRadiusPx = Math.min(
    outerRadiusPx * 0.96,
    maxRadius * Math.max(0.02, Math.min(1, layerParams.innerRadius))
  )

  const allNodes = visibleComputedData.nodes
  const allEdges = visibleComputedData.edges

  if (!allNodes.length || !allEdges.length) {
    return { cx, cy, innerRadiusPx, outerRadiusPx, groups: [], ribbons: [] }
  }

  // 僅保留至少有一條連線的節點（並依 series 分群排序讓同群弧段相鄰）
  const connectedIds = new Set<string>()
  for (const edge of allEdges) {
    connectedIds.add(getEdgeNodeId(edge.source))
    connectedIds.add(getEdgeNodeId(edge.target))
  }

  const seriesOrder: string[] = []
  const seenSeries = new Set<string>()
  for (const n of allNodes) {
    if (!seenSeries.has(n.series)) {
      seenSeries.add(n.series)
      seriesOrder.push(n.series)
    }
  }

  const activeNodes = allNodes
    .filter(n => connectedIds.has(n.id))
    .sort((a, b) => {
      const sa = seriesOrder.indexOf(a.series)
      const sb = seriesOrder.indexOf(b.series)
      if (sa !== sb) return sa - sb
      return a.index - b.index
    })

  const n = activeNodes.length
  if (!n) {
    return { cx, cy, innerRadiusPx, outerRadiusPx, groups: [], ribbons: [] }
  }

  const indexMap = new Map<string, number>()
  activeNodes.forEach((node, idx) => indexMap.set(node.id, idx))

  const matrix: number[][] = Array.from({ length: n }, () => Array(n).fill(0))
  const edgePairMap = new Map<string, ComputedDatumGraphEdge[]>()

  for (const edge of allEdges) {
    const si = indexMap.get(getEdgeNodeId(edge.source))
    const ti = indexMap.get(getEdgeNodeId(edge.target))
    if (si == null || ti == null) continue
    const weight = Math.max(0, edge.value ?? 1) || 1
    matrix[si][ti] += weight
    if (si !== ti) {
      matrix[ti][si] += weight
    }
    const pairKey = si <= ti ? `${si}:${ti}` : `${ti}:${si}`
    const members = edgePairMap.get(pairKey)
    if (members) members.push(edge)
    else edgePairMap.set(pairKey, [edge])
  }

  const chordGen = d3.chord()
    .padAngle(layerParams.padAngle)
    .sortSubgroups(d3.descending)

  const chords = chordGen(matrix)

  const groups: ChordGroupDatum[] = chords.groups.map(g => ({
    index: g.index,
    id: activeNodes[g.index].id,
    startAngle: g.startAngle,
    endAngle: g.endAngle,
    value: g.value,
    datum: activeNodes[g.index]
  }))

  const ribbons: ChordRibbonDatum[] = chords.map(chord => {
    const si = chord.source.index
    const ti = chord.target.index
    const pairKey = si <= ti ? `${si}:${ti}` : `${ti}:${si}`
    const members = edgePairMap.get(pairKey) ?? []
    return {
      id: `${activeNodes[si].id}-${activeNodes[ti].id}`,
      sourceIndex: si,
      targetIndex: ti,
      chord,
      sourceNode: activeNodes[si],
      targetNode: activeNodes[ti],
      value: chord.source.value,
      members,
      edgeDatum: members[0] ?? null
    }
  })

  return {
    cx,
    cy,
    innerRadiusPx,
    outerRadiusPx,
    groups,
    ribbons
  }
}

/** Chord 外環弧段極座標命中判斷（供 Canvas 與單元測試使用） */
export function hitTestChordGroup (
  groups: ChordGroupDatum[],
  cx: number,
  cy: number,
  innerRadiusPx: number,
  outerRadiusPx: number,
  x: number,
  y: number
): ChordGroupDatum | null {
  const dx = x - cx
  const dy = y - cy
  const r = Math.hypot(dx, dy)
  if (r < innerRadiusPx || r > outerRadiusPx) return null

  let angle = Math.atan2(dy, dx) + Math.PI / 2
  if (angle < 0) angle += Math.PI * 2

  for (const g of groups) {
    if (angle >= g.startAngle && angle <= g.endAngle) {
      return g
    }
  }
  return null
}

/**
 * ArcDiagram（弧線圖）版面計算（SVG 與 Canvas 共用）
 */
export function computeArcDiagramLayout ({
  layout,
  visibleComputedData,
  layerParams,
  fontSizePx
}: {
  layout: Layout
  visibleComputedData: ComputedData<'graph'>
  layerParams: NetworkPlotArcDiagramParams
  fontSizePx: number
}): ArcDiagramLayoutResult {
  const rawNodes = visibleComputedData.nodes
  const rawEdges = visibleComputedData.edges

  if (!rawNodes.length) {
    return { direction: layerParams.direction, baseline: 0, nodes: [], edges: [] }
  }

  // 計算每個節點的連線度數
  const degreeMap = new Map<string, number>()
  for (const n of rawNodes) degreeMap.set(n.id, 0)
  for (const e of rawEdges) {
    const s = getEdgeNodeId(e.source)
    const t = getEdgeNodeId(e.target)
    degreeMap.set(s, (degreeMap.get(s) ?? 0) + 1)
    degreeMap.set(t, (degreeMap.get(t) ?? 0) + 1)
  }

  // 依 sortBy 排序節點
  const seriesOrder: string[] = []
  const seenSeries = new Set<string>()
  for (const n of rawNodes) {
    if (!seenSeries.has(n.series)) {
      seenSeries.add(n.series)
      seriesOrder.push(n.series)
    }
  }

  const sortedNodes = [...rawNodes]
  if (layerParams.sortBy === 'series') {
    sortedNodes.sort((a, b) => {
      const sa = seriesOrder.indexOf(a.series)
      const sb = seriesOrder.indexOf(b.series)
      if (sa !== sb) return sa - sb
      return (degreeMap.get(b.id) ?? 0) - (degreeMap.get(a.id) ?? 0)
    })
  } else if (layerParams.sortBy === 'degree') {
    sortedNodes.sort((a, b) => (degreeMap.get(b.id) ?? 0) - (degreeMap.get(a.id) ?? 0))
  } else if (layerParams.sortBy === 'value') {
    sortedNodes.sort((a, b) => (b.value ?? 0) - (a.value ?? 0))
  }

  const labelGap = layerParams.nodeRadius + layerParams.labelOffset
  const maxLabelW = layerParams.labelVisible
    ? sortedNodes.reduce((max, n) => Math.max(max, estimateNetworkTextWidth(n.name, fontSizePx)), 0)
    : 0

  const isHorizontal = layerParams.direction === 'horizontal'
  const count = sortedNodes.length

  let baseline = 0
  let maxArcSpan = 0
  const nodes: ArcDiagramNodeDatum[] = []
  const nodeMap = new Map<string, ArcDiagramNodeDatum>()

  if (isHorizontal) {
    const bottomMargin = layerParams.labelVisible
      ? Math.min(layout.height * 0.34, maxLabelW * 0.72 + labelGap + 8)
      : layerParams.nodeRadius + 10
    const sidePadLeft = Math.max(layerParams.nodeRadius + 12, 24)
    const sidePadRight = layerParams.labelVisible
      ? Math.max(sidePadLeft, Math.min(layout.width * 0.16, maxLabelW * 0.65))
      : sidePadLeft
    baseline = Math.max(layerParams.nodeRadius + 20, layout.height - bottomMargin)
    maxArcSpan = Math.max(16, baseline - 12)

    const startX = sidePadLeft
    const endX = Math.max(startX, layout.width - sidePadRight)
    const step = count > 1 ? (endX - startX) / (count - 1) : 0

    sortedNodes.forEach((datum, index) => {
      const x = count > 1 ? startX + index * step : (startX + endX) / 2
      const item: ArcDiagramNodeDatum = {
        id: datum.id,
        index,
        x,
        y: baseline,
        degree: degreeMap.get(datum.id) ?? 0,
        datum
      }
      nodes.push(item)
      nodeMap.set(item.id, item)
    })
  } else {
    const leftMargin = layerParams.labelVisible
      ? Math.min(layout.width * 0.32, maxLabelW + labelGap + 10)
      : layerParams.nodeRadius + 10
    const vPad = Math.max(layerParams.nodeRadius + 12, fontSizePx)
    baseline = leftMargin
    maxArcSpan = Math.max(16, layout.width - baseline - 12)

    const startY = vPad
    const endY = Math.max(startY, layout.height - vPad)
    const step = count > 1 ? (endY - startY) / (count - 1) : 0

    sortedNodes.forEach((datum, index) => {
      const y = count > 1 ? startY + index * step : (startY + endY) / 2
      const item: ArcDiagramNodeDatum = {
        id: datum.id,
        index,
        x: baseline,
        y,
        degree: degreeMap.get(datum.id) ?? 0,
        datum
      }
      nodes.push(item)
      nodeMap.set(item.id, item)
    })
  }

  // 計算弧線線寬比例尺
  const edgeValues = rawEdges.map(e => e.value ?? 1)
  const minVal = edgeValues.length ? Math.min(...edgeValues) : 0
  const maxVal = edgeValues.length ? Math.max(...edgeValues) : 1
  const widthScale = minVal === maxVal
    ? () => (layerParams.arcWidthMin + layerParams.arcWidthMax) / 2
    : d3.scaleLinear().domain([minVal, maxVal]).range([layerParams.arcWidthMin, layerParams.arcWidthMax])

  const edges: ArcDiagramEdgeDatum[] = []
  for (const datum of rawEdges) {
    const source = nodeMap.get(getEdgeNodeId(datum.source))
    const target = nodeMap.get(getEdgeNodeId(datum.target))
    if (!source || !target || source.id === target.id) continue

    const halfDist = isHorizontal
      ? Math.abs(target.x - source.x) / 2
      : Math.abs(target.y - source.y) / 2
    const rx = isHorizontal ? halfDist : Math.min(halfDist, maxArcSpan)
    const ry = isHorizontal ? Math.min(halfDist, maxArcSpan) : halfDist

    edges.push({
      id: datum.id,
      source,
      target,
      strokeWidth: widthScale(datum.value ?? minVal),
      rx,
      ry,
      datum
    })
  }

  return {
    direction: layerParams.direction,
    baseline,
    nodes,
    edges
  }
}
