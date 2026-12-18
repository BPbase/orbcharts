import { describe, expect, it } from 'vitest'
import { createGraphData } from '../chart/createGraphData'
import { createGridData } from '../chart/createGridData'
import { createMultivariateData } from '../chart/createMultivariateData'
import { createSeriesData } from '../chart/createSeriesData'
import { createTreeData } from '../chart/createTreeData'
import type { Encoding, RawData } from '../types'
import { resolveSeriesColorKeys } from '../utils/encodingUtils'
import { createEncoding, testTheme } from './fixtures'

// Fixtures contain only independent rows. A tree with several roots wraps them in a virtual root.
function models(data: RawData, encoding: Encoding) {
  return {
    series: createSeriesData(data, encoding, testTheme).map(group => group.flat()),
    grid: createGridData(data, encoding, testTheme).map(group => group.flat()),
    multivariate: createMultivariateData(data, encoding, testTheme).map(group => group.flat()),
    tree: createTreeData(data, encoding, testTheme).map(root => root.children.length ? root.children : [root]),
    graph: createGraphData(data, encoding, testTheme).map(graph => graph.nodes)
  }
}

function expectGroups(data: RawData, dataset: Encoding['dataset'], expected: string[][]) {
  const encoding = createEncoding({ dataset, color: { by: 'dataset' } })
  for (const [model, groups] of Object.entries(models(data, encoding))) {
    expect(groups.map(rows => rows.map(d => d.id)), model).toEqual(expected)
    groups.forEach((rows, index) => {
      for (const row of rows) expect(row.color, model).toBe(testTheme.colors.light.data[index])
    })
  }
}

describe('跨模型 dataset 分組與排序', () => {
  const original = { from: 'dataset', sort: 'original' } as const

  it('空陣列不產生資料集，一維陣列缺少 dataset 時同組', () => {
    expectGroups([], original, [])
    expectGroups([[], []], original, [])
    expectGroups([{ id: 'a' }, { id: 'b', dataset: '' }], original, [['a', 'b']])
  })

  it('明確欄位優先，跨子陣列合併同名資料集，缺值才依原始子陣列索引分組', () => {
    const rows = [
      [{ id: 'a', name: 'North' }, { id: 'b' }],
      [],
      [{ id: 'c', name: 'North' }, { id: 'd', dataset: 'North' }]
    ]
    expectGroups(rows, { from: 'name', sort: ['dataset-2'] }, [['d'], ['a', 'c'], ['b']])
    expectGroups(rows, { ...original, ignore: true }, [['a', 'b', 'c', 'd']])
  })

  it('原始順序、自然排序與部分指定順序都使用排序後的 datasetIndex 取色', () => {
    const rows = ['D10', 'D2', 'D1'].map(id => ({ id, dataset: id }))
    expectGroups(rows, original, [['D10'], ['D2'], ['D1']])
    expectGroups(rows, { ...original, sort: 'alphabetical' }, [['D1'], ['D2'], ['D10']])
    expectGroups(rows, { ...original, sort: ['unknown', 'D1'] }, [['D1'], ['D10'], ['D2']])
  })

  it('fold 後各模型沿用相同資料集順序，色票依序納入展開與原始系列', () => {
    const data = [[{ series: 'A', id: 'a', value: 1 }], [{ series: 'B', id: 'b', value: 2 }]]
    const encoding = createEncoding({
      dataset: { ...original, sort: ['dataset-1'] },
      value: { ...createEncoding().value, fold: [{ from: 'value', name: 'Total' }] }
    })
    expect(resolveSeriesColorKeys(data, encoding)).toEqual(['B Total', 'B', 'A Total', 'A'])
    const palette = testTheme.colors.light.data
    for (const [model, groups] of Object.entries(models(data, encoding))) {
      const folded = model === 'series' || model === 'grid'
      expect(groups.map(([d]) => [d.series, d.color]), model).toEqual(folded
        ? [['B Total', palette[0]], ['A Total', palette[2]]]
        : [['B', palette[1]], ['A', palette[3]]])
    }
  })
})
