import { describe, expect, it } from 'vitest'
import type { ModelDatumGraphEdge, ModelDatumGraphNode } from '@orbcharts/core'
import { adjacencyLayout } from '../plugins/MatrixPlot/layout'

function node(id: string, name: string, index: number): ModelDatumGraphNode {
  return { id, name, index, modelType: 'graph', value: null, data: {}, color: '#123456',
    series: '', seriesIndex: 0, category: '', categoryIndex: 0 }
}

const nodes = [node('b', 'B', 1), node('a', 'A', 0), node('c', '', 2)]

function edge(id: string, source: ModelDatumGraphNode, target: ModelDatumGraphNode, value: number | null): ModelDatumGraphEdge {
  return { ...node(id, '', 0), value, source: source.id, sourceIndex: source.index, target: target.id, targetIndex: target.index }
}

describe('graph 鄰接矩陣', () => {
  it('兩軸使用相同節點順序，保留孤立節點、反向邊、自環與平行邊的原始資料', () => {
    const edges = [
      edge('ab', nodes[1], nodes[0], 0), edge('ab2', nodes[1], nodes[0], 4),
      edge('ba', nodes[0], nodes[1], 8), edge('aa', nodes[1], nodes[1], null)
    ]
    const layout = adjacencyLayout({ nodes, edges }, () => true)
    expect(layout.xTicks.map(t => t.label)).toEqual(['B', 'A', 'c'])
    expect(layout.yTicks).toEqual(layout.xTicks)
    expect([layout.rows, layout.columns]).toEqual([3, 3])
    expect(layout.cells.map(c => [c.row, c.column, c.fraction])).toEqual([
      [1, 0, 0.5], [1, 0.5, 0.5], [0, 1, 1], [1, 1, 1]
    ])
    layout.cells.forEach((cell, i) => expect(cell.datum).toBe(edges[i]))
  })

  it('解析以名稱引用的端點，忽略缺少端點的連線，篩選後仍保留節點', () => {
    const named = { ...edge('named', nodes[0], nodes[1], 3), source: 'B', target: 'A' }
    const dangling = { ...named, target: 'missing', targetIndex: -1 }
    const hidden = edge('hidden', nodes[1], nodes[0], 2)
    const layout = adjacencyLayout({ nodes, edges: [dangling, named, hidden] }, e => e.id !== 'hidden')
    expect(layout.cells).toEqual([{ datum: named, row: 0, column: 1, fraction: 1 }])
    expect(layout.rows).toBe(3)
    expect(adjacencyLayout(undefined, () => true)).toMatchObject({ rows: 0, columns: 0, cells: [] })
  })
})
