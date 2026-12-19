import type { EventData } from '@orbcharts/core'
import { edgeOpacity, indexNetwork, nodeOpacity, ribbonOpacity, selectNetwork } from '../plugins/NetworkPlot/networkHighlight'
import type { NetworkPlotStyles } from '../plugins/NetworkPlot/types'
import { describe, expect, it } from 'vitest'
import type { ComputedData, ComputedDatumGraphNode, ComputedDatumGraphEdge } from '../types/ComputedData'
import type { Layout } from '../types/PluginParams'
import {
  DEFAULT_NETWORK_PLOT_PLUGIN_PARAMS,
  DEFAULT_NETWORK_PLOT_CHORD_PARAMS,
  DEFAULT_NETWORK_PLOT_ARC_DIAGRAM_PARAMS
} from '../plugins/NetworkPlot/defaults'
import {
  computeHopDistances,
  computeCircularTargets,
  computeRadialRadii,
  computeChordLayout,
  hitTestChordGroup,
  computeArcDiagramLayout
} from '../plugins/NetworkPlot/networkLayout'

function makeNode (id: string, name: string, value: number, series: string, index: number): ComputedDatumGraphNode {
  return {
    id,
    index,
    modelType: 'graph',
    name,
    data: {},
    value,
    color: '#4E79A7',
    series,
    seriesIndex: 0,
    category: '',
    categoryIndex: 0,
    visible: true
  }
}

function makeEdge (id: string, source: string, target: string, value: number, index: number): ComputedDatumGraphEdge {
  return {
    id,
    index,
    modelType: 'graph',
    name: id,
    data: {},
    value,
    color: '#4E79A7',
    series: 'edge',
    seriesIndex: 0,
    category: '',
    categoryIndex: 0,
    source,
    sourceIndex: 0,
    target,
    targetIndex: 1,
    visible: true
  }
}

const sampleGraph: ComputedData<'graph'> = {
  nodes: [
    makeNode('gw', 'Gateway', 100, 'Gateway', 0),
    makeNode('auth', 'Auth', 80, 'Core', 1),
    makeNode('user', 'User', 60, 'Core', 2),
    makeNode('prod', 'Product', 70, 'Commerce', 3),
    makeNode('iso', 'Isolated', 10, 'Infra', 4)
  ],
  edges: [
    makeEdge('e1', 'gw', 'auth', 50, 0),
    makeEdge('e2', 'auth', 'user', 30, 1),
    makeEdge('e3', 'gw', 'prod', 40, 2)
  ]
}

const layout: Layout = {
  rootWidth: 600,
  rootHeight: 400,
  width: 560,
  height: 360,
  left: 20,
  right: 20,
  top: 20,
  bottom: 20
}

describe('networkLayout', () => {
  it('computeHopDistances 依 BFS 正確計算與焦點節點的跳數', () => {
    const res = computeHopDistances(sampleGraph.nodes, sampleGraph.edges, 'gw')
    expect(res.focusId).toBe('gw')
    expect(res.distances.get('gw')).toBe(0)
    expect(res.distances.get('auth')).toBe(1)
    expect(res.distances.get('prod')).toBe(1)
    expect(res.distances.get('user')).toBe(2)
    expect(res.distances.has('iso')).toBe(false)
    expect(res.maxDistance).toBe(2)

    // 支援以 name 查找
    const byName = computeHopDistances(sampleGraph.nodes, sampleGraph.edges, 'Auth')
    expect(byName.focusId).toBe('auth')
    expect(byName.distances.get('gw')).toBe(1)
    expect(byName.distances.get('user')).toBe(1)
  })

  it('computeCircularTargets 將所有節點均勻分布在圓周上', () => {
    const targets = computeCircularTargets(sampleGraph.nodes, layout)
    expect(targets.size).toBe(5)
    const cx = layout.width / 2
    const cy = layout.height / 2
    const radii = Array.from(targets.values()).map(p => Math.hypot(p.x - cx, p.y - cy))
    for (const r of radii) {
      expect(r).toBeCloseTo(radii[0], 5)
    }
  })

  it('computeRadialRadii 支援 focusNode 自我中心分層與無焦點依 series 分層', () => {
    const ego = computeRadialRadii(sampleGraph.nodes, sampleGraph.edges, layout, 'gw')
    expect(ego.focusId).toBe('gw')
    expect(ego.radii.get('gw')).toBe(0)
    expect(ego.radii.get('auth')!).toBeGreaterThan(0)
    expect(ego.radii.get('user')!).toBeGreaterThan(ego.radii.get('auth')!)
    expect(ego.radii.get('iso')!).toBeGreaterThan(ego.radii.get('user')!)

    const bySeries = computeRadialRadii(sampleGraph.nodes, sampleGraph.edges, layout, null)
    expect(bySeries.focusId).toBeNull()
    expect(bySeries.radii.get('auth')).toBe(bySeries.radii.get('user'))
  })

  it('computeChordLayout 建立對稱流量矩陣，僅為 target 的節點亦有弧段，且極座標命中正確', () => {
    const chord = computeChordLayout({
      layout,
      visibleComputedData: sampleGraph,
      layerParams: DEFAULT_NETWORK_PLOT_CHORD_PARAMS
    })
    // iso 沒有連線會被略過，其餘 4 個連通節點（含純 target 的 user、prod）都有弧段
    expect(chord.groups.length).toBe(4)
    expect(chord.groups.map(g => g.id)).toContain('user')
    expect(chord.groups.map(g => g.id)).toContain('prod')
    expect(chord.ribbons.length).toBe(3)

    const target = chord.groups[0]
    const midAngle = (target.startAngle + target.endAngle) / 2
    const midR = (chord.innerRadiusPx + chord.outerRadiusPx) / 2
    const px = chord.cx + midR * Math.sin(midAngle)
    const py = chord.cy - midR * Math.cos(midAngle)
    expect(hitTestChordGroup(chord.groups, chord.cx, chord.cy, chord.innerRadiusPx, chord.outerRadiusPx, px, py)?.id).toBe(target.id)
    // 圓心內不應命中外環
    expect(hitTestChordGroup(chord.groups, chord.cx, chord.cy, chord.innerRadiusPx, chord.outerRadiusPx, chord.cx, chord.cy)).toBeNull()
  })

  it('computeArcDiagramLayout 支援 horizontal / vertical 與不同排序方式', () => {
    const horiz = computeArcDiagramLayout({
      layout,
      visibleComputedData: sampleGraph,
      layerParams: { ...DEFAULT_NETWORK_PLOT_ARC_DIAGRAM_PARAMS, direction: 'horizontal', sortBy: 'value' },
      fontSizePx: 14
    })
    expect(horiz.nodes.length).toBe(5)
    expect(horiz.nodes[0].id).toBe('gw') // value 100 最大
    expect(horiz.nodes[horiz.nodes.length - 1].id).toBe('iso') // value 10 最小
    expect(horiz.nodes.every(n => n.y === horiz.baseline)).toBe(true)
    expect(horiz.edges.length).toBe(3)
    expect(horiz.edges.every(e => e.rx > 0 && e.ry > 0)).toBe(true)

    const vert = computeArcDiagramLayout({
      layout,
      visibleComputedData: sampleGraph,
      layerParams: { ...DEFAULT_NETWORK_PLOT_ARC_DIAGRAM_PARAMS, direction: 'vertical', sortBy: 'degree' },
      fontSizePx: 14
    })
    expect(vert.nodes.every(n => n.x === vert.baseline)).toBe(true)
    expect(vert.nodes[0].degree).toBeGreaterThanOrEqual(vert.nodes[vert.nodes.length - 1].degree)
  })
})

describe('NetworkPlot highlight', () => {
  const nodes = [...'ABCDE'].map((id, i) => ({
    ...makeNode(id, 'node-' + id, 1, i < 2 ? 'north' : 'south', i),
    category: i % 2 ? 'odd' : 'even'
  }))
  const edges = ['AB', 'CA', 'BC', 'BD'].map((id, i) => makeEdge(id, id[0], id[1], 1, i))
  const graph = indexNetwork({ nodes, edges })
  const defaults = DEFAULT_NETWORK_PLOT_PLUGIN_PARAMS
  function select(
    target: ComputedDatumGraphNode | ComputedDatumGraphEdge | null,
    styles: Partial<NetworkPlotStyles> = {}, index = graph, datasetIndex = 0
  ) {
    const event: EventData | null = target && {
      pluginName: 'NetworkPlot', layerName: 'ArcDiagram', datasetIndex, eventName: 'mouseover', target
    }
    return selectNetwork(index, { ...defaults, styles: { ...defaults.styles, ...styles } }, event)
  }

  it('selects incoming and outgoing links without expanding through the selected neighbors', () => {
    const state = select(nodes[0])
    expect(state).toEqual(select(nodes[0], { highlightTarget: 'adjacent' }))
    expect(state.nodeIds).toEqual(new Set(['A', 'B', 'C']))
    expect(state.edgeIds).toEqual(new Set(['AB', 'CA']))
    expect(state.directNode).toBe(nodes[0])
    expect(select(nodes[4])).toMatchObject({ nodes: [nodes[4]], edges: [] })
    expect(select(edges[0])).toMatchObject({ nodes: nodes.slice(0, 2), edges: [edges[0]], directNode: null, directEdge: edges[0] })
    expect(nodeOpacity(state, 'D', 0.14)).toBe(0.14)
    expect(edgeOpacity(state, 'BC', 0.45)).toBe(0.3)
    expect(edgeOpacity(state, 'CA', 0.85)).toBe(1)
    expect(edgeOpacity(state, 'CA', 0)).toBe(0)
  })

  it('keeps event identities separate but preserves all id and name matches for string defaults', () => {
    const link = { ...edges[3], id: 'A', name: 'node-C' }
    const index = indexNetwork({ nodes, edges: [link] })
    expect(select(nodes[0], {}, index)).toMatchObject({ nodes: [nodes[0]], edges: [] })
    expect(select(link, {}, index)).toMatchObject({ nodes: [nodes[1], nodes[3]], edges: [link] })
    expect(select(null, { highlightDefault: 'A' }, index)).toMatchObject({
      nodeIds: new Set(['A', 'B', 'D']), directNode: null, directEdge: null
    })
    expect(select(null, { highlightDefault: 'node-C' }, index).nodeIds).toEqual(new Set(['B', 'C', 'D']))
    expect(select(null, { highlightDefault: 'missing' }).active).toBe(false)
  })

  it('does not expand other modes or match IDs from a different dataset', () => {
    expect(select(nodes[0], { highlightTarget: 'datum' })).toMatchObject({ nodes: [nodes[0]], edges: [] })
    expect(select(edges[0], { highlightTarget: 'datum' })).toMatchObject({ nodes: [], edges: [edges[0]] })
    expect(select(nodes[0], { highlightTarget: 'series' }).nodes).toEqual(nodes.slice(0, 2))
    expect(select(nodes[0], { highlightTarget: 'category' }).nodeIds).toEqual(new Set(['A', 'C', 'E']))
    expect(select(nodes[0], { highlightTarget: 'none', highlightDefault: 'A' }).active).toBe(false)
    expect(select(nodes[0], {}, graph, 1)).toMatchObject({ active: true, nodes: [], edges: [], directNode: null })
    expect(select(nodes[0], { highlightTarget: 'series' }, graph, 1)).toMatchObject({ nodes: nodes.slice(0, 2), directNode: null })
  })

  it('uses only visible endpoints and links, including self-loops and parallel links', () => {
    const loop = makeEdge('loop', 'A', 'A', 1, 4)
    const parallel = makeEdge('parallel', 'A', 'B', 1, 5)
    const visibleComputedData = { nodes: nodes.slice(0, 2), edges: [edges[0], parallel, loop] }
    const index = indexNetwork(visibleComputedData)
    expect(select(nodes[0], {}, index)).toMatchObject(visibleComputedData)
    expect(select(nodes[2], {}, index).active).toBe(false)
    expect(select(loop, {}, index)).toMatchObject({ nodes: [nodes[0]], edges: [loop] })
    const selected = select(parallel, {}, index)
    expect(selected.edges).toEqual([parallel])
    const chord = computeChordLayout({ layout, visibleComputedData, layerParams: DEFAULT_NETWORK_PLOT_CHORD_PARAMS })
    const pair = chord.ribbons.find(r => r.members.includes(parallel))!
    expect(pair.members).toEqual([edges[0], parallel])
    expect(ribbonOpacity(selected, pair.members, 0.65)).toBeCloseTo(0.9)
  })
})
