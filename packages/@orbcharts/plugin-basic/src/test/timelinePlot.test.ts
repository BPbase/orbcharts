import { describe, expect, it } from 'vitest'
import type { ModelDatumMultivariate } from '@orbcharts/core'
import { timeBubbleMarks } from '../plugins/TimelinePlot/timeBubbles'
import type { TimelinePlotTimeBubbleParams } from '../plugins/TimelinePlot/types'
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
      expect(empty).toEqual({ bars: [], points: [], bubbles: [], bubbleInset: 0, categories: [], domain: undefined })
    }
  })

  it('標籤限制在各列邊界內，密集事件仍保留其他列的標籤', () => {
    const points = [{ id: 'b', x: 12, width: 30, row: 0 }, { id: 'a', x: 10, width: 30, row: 0 },
      { id: 'c', x: 12, width: 30, row: 1 }, { id: 'd', x: 100, width: 16, row: 0 },
      { id: 'e', x: 70, width: 200, row: 2 }]
    expect([...placeLabels(points, 10, 100)]).toEqual([['a', 25], ['c', 25], ['d', 92]])
  })
})

describe('數值泡泡時間軸', () => {
  const visible = () => true
  const params: TimelinePlotTimeBubbleParams = { bubbleDimensions: ['start', 'end'], radiusRange: [5, 15], collisionSpacing: 2 }
  const layout = { left: 10, top: 20, right: 0, bottom: 0, width: 300, height: 100, rootWidth: 310, rootHeight: 120 }

  it('各圖層獨立選擇維度與時間範圍，略過無效大小及時間，保留零與負數的原始事件', () => {
    const rows = [[datum('a', 0, -9, 20), datum('b', 1, 0, 40), datum('c', 2, null, 999),
      datum('d', 3, Infinity, 700), datum('e', 4, 2, NaN)]]
    const bubbles = timelineData(rows, { bubble: params }, visible)
    expect(bubbles.domain).toEqual([20, 40])
    expect(bubbles.categories).toEqual(['0', '1'])
    expect(bubbles.bubbles.map(b => b.magnitude)).toEqual([9, 0])
    expect(bubbles.bubbles[0].datum).toBe(rows[0][0])
    const combined = timelineData(rows, { bubble: params, point: 0 }, d => d.id === 'a')
    expect(combined.domain).toEqual([-9, 20])
    expect(combined.points[0].start).toBe(-9)
    const auto = timelineData(rows, { bubble: { ...params, bubbleDimensions: 'auto' } }, d => d.id === 'b')
    expect(auto.bubbles[0]).toMatchObject({ start: 0, magnitude: 40 })
    expect(timelineData(rows, { bubble: { ...params, bubbleDimensions: [1, 'missing'] } }, visible).domain).toBeUndefined()
  })

  it('平方根半徑涵蓋端點，水平座標與時間軸一致，空資料與零寬版面不繪製', () => {
    const rows = [[datum('a', 0, 0, 0), datum('b', 0, 25, 50), datum('c', 0, 100, 100)]]
    const data = timelineData(rows, { bubble: params }, visible)
    const bounds = timelineBounds(data, layout)
    const marks = timeBubbleMarks(data, bounds, params)
    expect(marks.map(m => [m.x, m.width / 2])).toEqual([[25, 5], [160, 10], [295, 15]])
    expect(timeBubbleMarks(data, timelineBounds(data, { ...layout, width: 0 }), params)).toEqual([])
    expect(timeBubbleMarks(timelineData([], {}, visible), bounds, params)).toEqual([])
  })

  it('極小半徑與零間距仍可正常定位', () => {
    const small: TimelinePlotTimeBubbleParams = { ...params, radiusRange: [1e-16, 1e-16], collisionSpacing: 0 }
    const data = timelineData([[datum('a', 0, 1, 0), datum('b', 0, 1, 100)]], { bubble: small }, visible)
    const marks = timeBubbleMarks(data, timelineBounds(data, layout), small)
    expect(marks.map(m => m.width)).toEqual([2e-16, 2e-16])
    expect(marks.every(m => Number.isFinite(m.x) && Number.isFinite(m.y))).toBe(true)
  })

  it('同時刻與相近事件避讓並留在各列內，擁擠時跨列等值等大，重算位置穩定', () => {
    const dense = Array.from({ length: 15 }, (_, i) => datum(String(i), 0, 1, i % 2))
    const data = timelineData([[...dense, datum('other', 1, 1, 100)]], { bubble: params }, visible)
    const bounds = timelineBounds(data, layout)
    const marks = timeBubbleMarks(data, bounds, params)
    expect(marks).toEqual(timeBubbleMarks(data, bounds, params))
    expect(new Set(marks.map(m => m.width)).size).toBe(1)
    for (const [i, mark] of marks.entries()) {
      expect(mark.x).toBe(bounds.x(data.bubbles[i].start))
      const center = bounds.y(data.bubbles[i].row)
      expect(Math.abs(mark.y - center) + mark.width / 2).toBeLessThanOrEqual(bounds.rowHeight / 2 + 1e-8)
      for (const other of marks.slice(i + 1)) {
        expect(Math.hypot(mark.x - other.x, mark.y - other.y) + 1e-8).toBeGreaterThanOrEqual((mark.width + other.width) / 2)
      }
    }
  })
})
