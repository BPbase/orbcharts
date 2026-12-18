import { describe, expect, it, vi } from 'vitest'
import { BehaviorSubject, of } from 'rxjs'
import { sameVisibility, seriesFilter, VISIBLE_SERIES_RULE } from '../../../../shared/visibleSeries'
import { GridPlot, MatrixPlot, OrbitPlot, PartitionPlot, PolarPlot, RacingPlot, RankPlot } from '../plugins'
import { gridComputedDataObservable } from '../plugins/GridPlot/contextObservables'
import { DEFAULT_SERIES_PLOT_PARAMS } from '../plugins/GridPlot/defaults'
import type { GridPlotPluginParams } from '../plugins/GridPlot/types'
import type { ModelDatumGrid } from '@orbcharts/core'

describe('visibleSeries', () => {
  it('round-trips the all sentinel and lists without treating reserved names as options', () => {
    for (const Plot of [GridPlot, MatrixPlot, OrbitPlot, PartitionPlot, PolarPlot, RacingPlot, RankPlot]) {
      const plot = new Plot({})
      try {
        expect(plot.getParams()).toHaveProperty('visibleSeries', 'all')
        for (const visibleSeries of [['all', 'Growth'], ['Revenue'], [], 'all'] as const) {
          plot.updateParams({ visibleSeries: typeof visibleSeries === 'string' ? visibleSeries : [...visibleSeries] })
          expect(plot.getParams()).toHaveProperty('visibleSeries', visibleSeries)
        }
      } finally {
        plot.destroy()
      }
    }
  })

  it('validates names, short-circuits the predicate and keeps the original order', () => {
    for (const bad of ['Revenue', null, 0, ['A', 1], {}, [false]]) {
      expect(VISIBLE_SERIES_RULE.test(bad)).toBe(false)
    }
    const rows = ['all', 'A', 'B', 'C'].map(series => ({ series }))
    const visibleFilter = vi.fn((d: { series: string }) => d.series !== 'B')
    const params = { visibleSeries: ['C', 'all', 'B', 'C'], visibleFilter }
    expect(rows.filter(seriesFilter(params))).toEqual([rows[0], rows[3]])
    expect(visibleFilter).toHaveBeenCalledTimes(3)
    expect(sameVisibility(params, { ...params, visibleSeries: [...params.visibleSeries] })).toBe(true)
    expect(sameVisibility(params, { ...params, visibleFilter: () => false })).toBe(false)
    expect(rows.filter(seriesFilter({ visibleSeries: 'all', visibleFilter }))).toHaveLength(3)
    expect(rows.filter(seriesFilter({ visibleSeries: ['missing'], visibleFilter }))).toEqual([])
  })

  it('reselects final series names in place without renumbering or restarting on style changes', () => {
    vi.useFakeTimers()
    const rows = ['2330 MA20', '2454 MA20'].map((series, seriesIndex): ModelDatumGrid[] => [{
      id: String(seriesIndex), series, seriesIndex, name: '', category: 'Jan', categoryIndex: 0,
      value: 1, index: seriesIndex, modelType: 'grid', color: '#abcdef', data: {}
    }])
    const params: GridPlotPluginParams = { ...DEFAULT_SERIES_PLOT_PARAMS, visibleSeries: ['2454 MA20'] }
    const pluginParams$ = new BehaviorSubject(params)
    const seen: number[][] = []
    const sub = gridComputedDataObservable({ selectedGridData$: of(rows), pluginParams$ })
      .subscribe(data => seen.push(data.flat().filter(d => d.visible).map(d => d.seriesIndex)))
    try {
      vi.runAllTimers()
      pluginParams$.next({ ...params, visibleSeries: ['2454 MA20'], styles: { ...params.styles, highlightTarget: 'none' } })
      vi.runAllTimers()
      for (const visibleSeries of [['MA20'], [], 'all'] as (string[] | 'all')[]) {
        pluginParams$.next({ ...params, visibleSeries })
        vi.runAllTimers()
      }
      expect(seen).toEqual([[1], [], [], [0, 1]])
    } finally {
      sub.unsubscribe()
      vi.useRealTimers()
    }
  })
})
