import { describe, it, expect } from 'vitest'
import type { ComputedDatumGraphEdge, ComputedDatumGraphNode, Layout } from '../plugins/FlowPlot/types'
import { DEFAULT_FLOW_PLOT_ALLUVIAL_PARAMS, DEFAULT_FLOW_PLOT_SANKEY_PARAMS } from '../plugins/FlowPlot/defaults'
import {
  computeFlowLabelPosition,
  computeFlowLayout,
  filterAcyclicEdges,
  hitTestFlowNode
} from '../plugins/FlowPlot/flowLayout'

function makeNode (id: string, name: string, series: string, seriesIndex: number, value: number): ComputedDatumGraphNode {
  return {
    id,
    index: seriesIndex,
    name,
    series,
    seriesIndex,
    category: '',
    categoryIndex: 0,
    value,
    color: '#4e79a7',
    modelType: 'graph',
    visible: true
  } as ComputedDatumGraphNode
}

function makeEdge (id: string, source: string, target: string, value: number): ComputedDatumGraphEdge {
  return {
    id,
    index: 0,
    name: id,
    series: 'Flow',
    seriesIndex: 0,
    category: '',
    categoryIndex: 0,
    source,
    sourceIndex: 0,
    target,
    targetIndex: 1,
    value,
    color: '#4e79a7',
    modelType: 'graph',
    visible: true
  } as ComputedDatumGraphEdge
}

const layout: Layout = {
  width: 600,
  height: 360,
  left: 20,
  top: 20,
  right: 20,
  bottom: 20,
  rootWidth: 640,
  rootHeight: 400
}

describe('flowLayout', () => {
  it('filters self-loops and cyclic back-edges to keep graph acyclic', () => {
    const nodes = [
      makeNode('a', 'A', 'S1', 0, 10),
      makeNode('b', 'B', 'S1', 0, 10),
      makeNode('c', 'C', 'S2', 1, 10)
    ]
    const edges = [
      makeEdge('e1', 'a', 'b', 30),
      makeEdge('e2', 'b', 'c', 20),
      makeEdge('e-self', 'b', 'b', 5),
      makeEdge('e-back', 'c', 'a', 15),
      makeEdge('e-zero', 'a', 'c', 0)
    ]

    const filtered = filterAcyclicEdges(nodes, edges)
    expect(filtered.map(e => e.id)).toEqual(['e1', 'e2'])
  })

  it('computes Sankey node bounds and horizontal bezier link paths within extent', () => {
    const nodes = [
      makeNode('src', 'Source', 'S1', 0, 100),
      makeNode('mid1', 'Mid 1', 'S2', 1, 60),
      makeNode('mid2', 'Mid 2', 'S2', 1, 40),
      makeNode('dst', 'Target', 'S3', 2, 100),
      makeNode('isolated', 'Isolated', 'S3', 2, 5)
    ]
    const edges = [
      makeEdge('e1', 'src', 'mid1', 60),
      makeEdge('e2', 'src', 'mid2', 40),
      makeEdge('e3', 'mid1', 'dst', 60),
      makeEdge('e4', 'mid2', 'dst', 40)
    ]

    const result = computeFlowLayout({
      layout,
      visibleComputedData: { nodes, edges },
      layerParams: DEFAULT_FLOW_PLOT_SANKEY_PARAMS
    })

    // 孤立節點應排除，其餘 4 個節點與 4 條連線皆成功計算
    expect(result.nodes).toHaveLength(4)
    expect(result.links).toHaveLength(4)
    expect(result.maxDepth).toBe(2)

    for (const n of result.nodes) {
      expect(n.x0).toBeGreaterThanOrEqual(0)
      expect(n.x1).toBeLessThanOrEqual(layout.width + 0.01)
      expect(n.y0).toBeGreaterThanOrEqual(0)
      expect(n.y1).toBeLessThanOrEqual(layout.height + 0.01)
      expect(n.x1 - n.x0).toBeCloseTo(DEFAULT_FLOW_PLOT_SANKEY_PARAMS.nodeWidth, 3)
    }

    for (const l of result.links) {
      expect(l.path.startsWith('M')).toBe(true)
      expect(l.width).toBeGreaterThan(0)
    }

    // 命中測試能精準命中節點矩形內座標
    const srcNode = result.nodes.find(n => n.id === 'src')!
    const hit = hitTestFlowNode(result.nodes, (srcNode.x0 + srcNode.x1) / 2, (srcNode.y0 + srcNode.y1) / 2)
    expect(hit?.id).toBe('src')
    expect(hitTestFlowNode(result.nodes, -10, -10)).toBeNull()
  })

  it('sorts Alluvial column nodes descending by value when nodeSort is value', () => {
    const nodes = [
      makeNode('a', 'A', 'S1', 0, 100),
      makeNode('small', 'Small', 'S2', 1, 20),
      makeNode('big', 'Big', 'S2', 1, 80)
    ]
    const edges = [
      makeEdge('e1', 'a', 'small', 20),
      makeEdge('e2', 'a', 'big', 80)
    ]

    const result = computeFlowLayout({
      layout,
      visibleComputedData: { nodes, edges },
      layerParams: { ...DEFAULT_FLOW_PLOT_ALLUVIAL_PARAMS, nodeSort: 'value' }
    })

    const bigNode = result.nodes.find(n => n.id === 'big')!
    const smallNode = result.nodes.find(n => n.id === 'small')!
    expect(bigNode.y0).toBeLessThan(smallNode.y0)
  })

  it('positions labels inward in auto mode to prevent clipping at left/right edges', () => {
    const leftNode = {
      id: 'l',
      x0: 0,
      y0: 10,
      x1: 16,
      y1: 50,
      value: 10,
      depth: 0,
      datum: makeNode('l', 'Left', 'S1', 0, 10)
    }
    const rightNode = {
      id: 'r',
      x0: 584,
      y0: 10,
      x1: 600,
      y1: 50,
      value: 10,
      depth: 2,
      datum: makeNode('r', 'Right', 'S2', 1, 10)
    }

    const leftLabel = computeFlowLabelPosition(leftNode, 600, 6, 'auto')
    expect(leftLabel.anchor).toBe('start')
    expect(leftLabel.x).toBe(22)

    const rightLabel = computeFlowLabelPosition(rightNode, 600, 6, 'auto')
    expect(rightLabel.anchor).toBe('end')
    expect(rightLabel.x).toBe(578)
  })
})
