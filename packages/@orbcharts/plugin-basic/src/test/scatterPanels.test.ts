import { describe, expect, it } from 'vitest'
import { of, firstValueFrom } from 'rxjs'
import { ScatterPlot } from '../plugins/ScatterPlot/ScatterPlot'
import { scatterGroups, scatterRows } from '../plugins/ScatterPlot/scatterPanels'
import { visibleComputedXYDataObservable, xyMinMaxObservable } from '../plugins/ScatterPlot/contextObservables'
import { SCATTER_MODES, separateByRule } from '../utils/panel/grouping'

function observation(series: string, categoryIndex: number, x: number | null, y: number | null) {
  const category = ['North', 'South', 'West'][categoryIndex]
  return {
    id: series + category, name: 'A', category, categoryIndex, series, seriesIndex: series === 'Online' ? 0 : 1,
    modelType: 'multivariate' as const, color: '#444', index: 0, value: x, visible: true, data: {},
    axisX: 0, axisY: 0, multivariate: [x, y].map((value, index) => ({ index, value, name: ['x', 'y'][index] }))
  }
}

describe('ScatterPlot category panels', () => {
  const south = observation('Online', 1, 0, 20)
  const west = observation('Online', 2, 5, 15)
  const north = observation('Retail', 0, 10, 30)
  const retail = observation('Retail', 1, 15, 35)
  const series = [[south, west], [north, retail]]

  it('orders sparse panels by the encoded category index and retains the original observations', () => {
    const groups = scatterGroups(series, 'category')
    expect(groups.map(g => g.title)).toEqual(['North', 'South', 'West'])
    expect(groups.map(g => g.items)).toEqual([[[north]], [[south], [retail]], [[west]]])
    const rows = scatterRows([[south], [retail]], groups, 'category')
    expect(rows).toEqual([[], [south, retail], []])
    expect(rows[1][0]).toBe(south)
    expect(scatterRows([[], []], groups, 'category')).toEqual([[], [], []])
    expect(scatterGroups([], 'category')).toEqual([])
  })

  it('keeps empty series slots after filtering and rejects invalid coordinate pairs', async () => {
    const rows = await firstValueFrom(visibleComputedXYDataObservable({
      computedXYData$: of([[{ ...south, visible: false }], [north]])
    }))
    expect(rows).toEqual([[], [north]])
    const limits = await firstValueFrom(xyMinMaxObservable({
      computedData$: of([[south, north, observation('A', 1, null, 400), observation('B', 2, -99, Infinity)]]),
      xyValueIndex$: of([0, 1])
    }))
    expect(limits).toEqual({ minX: 0, maxX: 10, minY: 20, maxY: 30 })
  })

  it('round-trips category and leaves the existing series-based drawing order intact', () => {
    const plot = new ScatterPlot({ separateBy: 'category' })
    const params = plot.getParams()
    if (!('separateBy' in params)) throw new Error('Missing separateBy')
    const saved = JSON.stringify({ separateBy: params.separateBy })
    plot.updateParams({ separateBy: 'none' })
    plot.updateParams(JSON.parse(saved))
    expect(plot.getParams()).toMatchObject({ separateBy: 'category' })
    expect(['none', 'series', 'category', 'name', 'dataset'].map(separateByRule(SCATTER_MODES).test))
      .toEqual([true, true, true, false, false])
    for (const mode of ['none', 'series'] as const) {
      expect(scatterRows(series, scatterGroups(series, mode), mode)).toBe(series)
    }
  })
})
