import { describe, expect, it } from 'vitest'
import type { ModelDatumMultivariate } from '@orbcharts/core'
import { placeLabels, timelineBounds, timelineData } from '../plugins/TimelinePlot/layout'

function datum(id: string, categoryIndex: number, end: number | null, start: number | null): ModelDatumMultivariate {
  return { id, name: id, index: 0, categoryIndex, category: String(categoryIndex), series: 'A', seriesIndex: 0,
    modelType: 'multivariate', color: '#333', value: null, data: {},
    multivariate: [{ index: 0, name: 'end', value: end }, { index: 1, name: 'start', value: start }] }
}
const all = () => true

describe('TimelinePlot', () => {
  it('依名稱或索引選維度，略過不完整及反向區間，保留零時刻與零長度任務', () => {
    const rows = [[datum('a', 4, 200, 0), datum('b', 2, 80, 80), datum('c', 1, 10, 20), datum('d', 3, null, 20)]]
    const data = timelineData(rows, { interval: ['start', 'end'], point: 1 }, all)
    expect(data.domain).toEqual([0, 200])
    expect(data.categories).toEqual(['1', '2', '3', '4'])
    expect(data.bars.map(d => [d.datum.id, d.row])).toEqual([['a', 3], ['b', 1]])
    expect(data.points.map(d => d.start)).toEqual([0, 80, 20, 20])
    const bounds = timelineBounds(data, { left: 10, top: 0, right: 0, bottom: 0, width: 400, height: 100, rootWidth: 410, rootHeight: 100 })
    expect([bounds.x(0), bounds.x(10), bounds.x(200)]).toEqual([10, 30, 410])
  })

  it('僅採用可見圖層與可見資料的範圍，空資料及缺少維度時沒有刻度', () => {
    const rows = [[datum('a', 0, 90, 10), datum('b', 1, 200, 100)]]
    const data = timelineData(rows, { point: 'auto' }, d => d.id === 'a')
    expect(data.points[0].start).toBe(90)
    expect(data.domain![0]).toBeLessThan(90)
    expect(data.domain![1]).toBeGreaterThan(90)
    for (const empty of [timelineData([], { point: 'auto' }, all), timelineData(rows, {}, all),
      timelineData(rows, { point: 'other' }, all), timelineData(rows, { point: 0 }, () => false)]) {
      expect(empty).toEqual({ bars: [], points: [], categories: [], domain: undefined })
    }
  })

  it('標籤限制在各列邊界內，密集事件仍保留其他列的標籤', () => {
    const points = [{ id: 'b', x: 12, width: 30, row: 0 }, { id: 'a', x: 10, width: 30, row: 0 },
      { id: 'c', x: 12, width: 30, row: 1 }, { id: 'd', x: 100, width: 16, row: 0 },
      { id: 'e', x: 70, width: 200, row: 2 }]
    expect([...placeLabels(points, 10, 100)]).toEqual([['a', 25], ['c', 25], ['d', 92]])
  })
})
