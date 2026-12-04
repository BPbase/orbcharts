import { describe, expect, it } from 'vitest'
import { createGraphData } from '../chart/createGraphData'
import { createEncoding, testTheme } from './fixtures'

describe('createGraphData', () => {
  const rawData = [
    { id: 'n1', name: 'Node 1', value: 10 },
    { id: 'n2', name: 'Node 2', value: 20 },
    { id: 'n3', name: 'Node 3', value: 30 },
    { id: 'e1', source: 'n1', target: 'n2', value: 5 },
    { id: 'e2', source: 'n2', target: 'n3', value: 8 }
  ]

  it('有 source、target 的資料為 edge，其餘為 node', () => {
    const [graph] = createGraphData(rawData, createEncoding(), testTheme)
    expect(graph.nodes.map(d => d.id)).toEqual(['n1', 'n2', 'n3'])
    expect(graph.edges.map(d => d.id)).toEqual(['e1', 'e2'])
  })

  it('edge 的 sourceIndex、targetIndex 對應 node 的索引', () => {
    const [graph] = createGraphData(rawData, createEncoding(), testTheme)
    expect(graph.edges.map(d => [d.sourceIndex, d.targetIndex])).toEqual([[0, 1], [1, 2]])
  })
})
