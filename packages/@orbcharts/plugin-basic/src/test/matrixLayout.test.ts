import { describe, expect, it } from 'vitest'
import type { ModelDatumGrid } from '@orbcharts/core'
import { DEFAULT_MATRIX_PLOT_PARAMS } from '../plugins/MatrixPlot/defaults'
import { matrixBounds, matrixLayout } from '../plugins/MatrixPlot/layout'

function point(id: string, index: number, value: number | null, date?: Date, series = 'A'): ModelDatumGrid {
  return { id, index, modelType: 'grid', name: id, data: {}, value, color: '#abc',
    category: 'c' + index, categoryIndex: index, categoryTime: date?.getTime(), series, seriesIndex: 0 }
}

describe('MatrixPlot', () => {
  const grid = DEFAULT_MATRIX_PLOT_PARAMS
  const calendar = { ...grid, layout: 'calendar' as const }

  it('保留零與缺項的位置，同格多筆依序並排', () => {
    const data = [[point('x', 0, 0), point('missing', 1, null), point('y', 2, 4), point('z', 2, 9)]]
    const m = matrixLayout(data, grid, 'en-US')
    expect(m.columns).toBe(3)
    expect(m.cells.map(c => [c.datum.id, c.column, c.fraction])).toEqual([['x', 0, 1], ['y', 2, 0.5], ['z', 2.5, 0.5]])
    expect(matrixLayout(data, grid, 'en-US', [2, 2]).xTicks).toEqual([{ index: 0, label: 'c2' }])
    expect(matrixLayout(data, { ...grid, visibleFilter: () => false }, 'en-US').rows).toBe(0)
  })

  it('以當地星期一換欄，跨閏日與夏令時間仍保留缺少的星期', () => {
    const m = matrixLayout([[point('leap', 0, 7, new Date(2024, 1, 29)), point('sunday', 1, 9, new Date(2024, 2, 10, 23)),
      point('monday', 2, 8, new Date(2024, 2, 11)), point('invalid', 3, 4)],
    [point('other', 2, 1, new Date(2024, 2, 11), 'B')]], calendar, 'en-US')
    expect(m.cells.map(c => [c.datum.id, c.column, c.row])).toEqual([['leap', 0, 3], ['sunday', 1, 6], ['monday', 2, 0], ['other', 2, 7]])
    expect(m.yTicks[7].label).toBe('B · Mon')
    expect(m.rows).toBe(14)
  })

  it('跨年月份有年份，格子保持正方形，空日曆可以正常繪製', () => {
    const m = matrixLayout([[point('end', 0, 1, new Date(2024, 11, 31)), point('start', 1, 2, new Date(2025, 0, 8))]], calendar, 'en-US')
    expect(m.xTicks.map(t => t.label)).toEqual(['Dec 2024', 'Jan 2025'])
    const bounds = matrixBounds(m, { left: 10, top: 20, width: 200, height: 140, right: 0, bottom: 0, rootWidth: 210, rootHeight: 160 })
    expect(bounds).toEqual({ width: 20, height: 20, left: 90, top: 20 })
    expect(matrixLayout([], calendar, 'zh-TW').cells).toEqual([])
  })
})
