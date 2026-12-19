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

  it('只有一組且省略 dataset 時，包成二維陣列仍保留原本的連線', () => {
    expect(createGraphData([rawData], createEncoding(), testTheme))
      .toEqual(createGraphData(rawData, createEncoding(), testTheme))
  })

  it('各子陣列獨立配對重複的 ID，使用原始子陣列索引分組後才排序', () => {
    const nodes = [{ id: 'a' }, { id: 'b' }]
    const edge = { id: 'ab', source: 'a', target: 'b' }
    const graphs = createGraphData([
      [...nodes, { ...edge, value: 5 }],
      [],
      [{ ...edge, value: 8 }, nodes[1], nodes[0]]
    ], createEncoding({ dataset: { from: 'dataset', sort: ['dataset-2', 'dataset-0'] } }), testTheme)
    expect(graphs.map(g => g.edges.map(e => [e.value, e.sourceIndex, e.targetIndex]))).toEqual([
      [[8, 1, 0]], [[5, 0, 1]]
    ])
  })

  it('連線不會建立額外的 dataset，也不會改變以節點首次出現為準的順序', () => {
    const edge = { id: 'ab', source: 'a', target: 'b' }
    const graphs = createGraphData([
      [{ ...edge, dataset: 'B' }, { ...edge, dataset: 'missing' }, { id: 'a' }, edge],
      [{ id: 'a', dataset: 'B' }, { id: 'b', dataset: 'B' }]
    ], createEncoding(), testTheme)
    expect(graphs.map(g => [g.nodes.length, g.edges.length])).toEqual([[1, 0], [2, 1]])
  })

  it('依 dataset.from 逐列分組，不從端點推測缺少欄位的連線所屬組別', () => {
    const graphs = createGraphData([[
      { id: 'a', series: 'north' }, { id: 'b', series: 'north' },
      { id: 'explicit', source: 'a', target: 'b', series: 'north' },
      { id: 'implicit', source: 'a', target: 'b' }
    ]], createEncoding({ dataset: { from: 'series', sort: 'original' } }), testTheme)
    expect(graphs.map(g => g.edges.map(e => e.id))).toEqual([['explicit']])
  })

  it('ignore 合併所有子陣列，允許連線與節點分開輸入', () => {
    const [graph] = createGraphData([rawData.slice(0, 3), rawData.slice(3)],
      createEncoding({ dataset: { from: 'dataset', sort: 'original', ignore: true } }), testTheme)
    expect(graph.edges.map(e => e.id)).toEqual(['e1', 'e2'])
  })

  it('不同 id 但同名的節點，edge 依 id 對應到各自的節點', () => {
    const [graph] = createGraphData([
      { id: 'root', name: '公司' },
      { id: 'a', name: '王小明' },
      { id: 'b', name: '王小明' },
      { id: 'c', name: '王小明' },
      { id: 'e1', source: 'a', target: 'root' },
      { id: 'e2', source: 'b', target: 'root' },
      { id: 'e3', source: 'c', target: 'root' }
    ], createEncoding(), testTheme)
    const idOf = (index: number) => graph.nodes.find(d => d.index === index)?.id
    expect(graph.edges.map(d => [d.id, idOf(d.sourceIndex), idOf(d.targetIndex)])).toEqual([
      ['e1', 'a', 'root'],
      ['e2', 'b', 'root'],
      ['e3', 'c', 'root']
    ])
  })

  it('source、target 也可以用 name 指定節點；同名時取第一個，name 不會覆蓋其他節點的 id', () => {
    const [graph] = createGraphData([
      { id: 'n1', name: 'A' },
      { id: 'n2', name: 'B' },
      { id: 'n3', name: 'B' },
      { id: 'n4', name: 'n1' },
      { id: 'e1', source: 'A', target: 'B' },
      { id: 'e2', source: 'n1', target: 'n3' }
    ], createEncoding(), testTheme)
    const idOf = (index: number) => graph.nodes.find(d => d.index === index)?.id
    expect(graph.edges.map(d => [d.id, idOf(d.sourceIndex), idOf(d.targetIndex)])).toEqual([
      ['e1', 'n1', 'n2'],
      ['e2', 'n1', 'n3']
    ])
  })
})
