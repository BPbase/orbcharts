import { describe, expect, it } from 'vitest'
import { collectFrames, orderedTrajectories } from '../plugins/ScatterPlot/scatterSequence'

function point(series: string, value: number | null, id: string) {
  return {
    x: 1, y: 2,
    datum: { series, id, index: 0, seriesIndex: 0, category: '', categoryIndex: 0, name: id,
      value, visible: true, color: '#555', data: {}, modelType: 'multivariate' as const,
      multivariate: [{ index: 0, name: 'year', value }] }
  }
}

describe('散佈圖影格與軌跡', () => {
  const a = point('A', 2021, 'a')
  const b = point('B', 2019, 'b')
  const c = point('A', 2019, 'c')
  const d = point('A', 2019, 'd')
  const missing = point('A', null, 'e')

  it('依名稱或索引跨系列收集有限影格、去重排序', () => {
    const groups = [[], [a.datum, c.datum, d.datum, missing.datum], [b.datum, point('B', NaN, 'f').datum]]
    for (const dimension of [0, 'year']) {
      expect(collectFrames(groups, dimension)).toEqual({ index: 0, values: [2019, 2021] })
    }
    expect(collectFrames(groups, 'absent').values).toEqual([])
    expect(collectFrames([], 0).values).toEqual([])
  })

  it('依系列穩定排序，忽略無效維度與不足兩點的軌跡', () => {
    const points = [a, b, c, d, missing]
    expect(orderedTrajectories(points, 'year')).toEqual([[c, d, a]])
    expect(orderedTrajectories(points, 0)).toEqual([[c, d, a]])
    expect(orderedTrajectories(points, 'auto')).toEqual([[a, c, d, missing]])
    expect(orderedTrajectories(points, 'absent')).toEqual([])
    expect(points).toEqual([a, b, c, d, missing])
  })
})
