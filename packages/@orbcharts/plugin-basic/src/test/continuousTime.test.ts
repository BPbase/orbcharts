import { describe, expect, it } from 'vitest'
import { timeDomain, nearestTimeIndex } from '../utils/continuousTime'
import { continuousTimeTicks } from '../utils/timeTicks'

describe('GridPlot 連續時間', () => {
  const rows = [60, 0, null, 5].map((categoryTime, categoryIndex) => ({ categoryTime, categoryIndex }))
  const axis = { scaleDomain: [0, 'max'] as [number, 'max'], scalePadding: 0.5, reverse: false }

  it('依原始索引選取範圍，再依最小正時間差留白', () => {
    expect(timeDomain(rows, axis)).toEqual([-2.5, 62.5])
    expect(timeDomain(rows, { ...axis, scaleDomain: [1, 3], scalePadding: 0 })).toEqual([0, 5])
    expect(timeDomain([], axis)).toEqual([0, 1])
    expect(timeDomain([rows[1]], axis)).toEqual([-43200000, 43200000])
  })
  it('吸附可見範圍內最接近游標時間的資料點', () => {
    expect(nearestTimeIndex(rows, 19, [0, 60])).toBe(3)
    expect(nearestTimeIndex(rows, 38, [0, 60])).toBe(0)
    expect(nearestTimeIndex(rows, 15, [10, 20])).toBe(-1)
  })
  it('跨週範圍仍依指定的半小時刻度排列', () => {
    const start = new Date(2026, 0, 10, 9).getTime()
    const end = start + 8 * 24 * 3600000
    const ticks = continuousTimeTicks([start, end], [start, end], { every: 'minute', step: 30 }, 500, '%H:%M', 'zh-TW')
    expect(ticks.values).toHaveLength(8 * 48 + 1)
    expect(ticks.values[1]).toBe(start + 1800000)
  })
  it('固定刻度可以落在資料空檔，all 去除重複時間', () => {
    const hour = 3600000
    const start = new Date(2026, 2, 1, 9).getTime()
    const end = start + 3 * hour
    const times = [end, null, start, start]
    const ticks = continuousTimeTicks(times, [start, end], { every: 'hour' }, 500, '%H:%M', 'zh-TW')
    expect(ticks.labels).toEqual(['09:00', '10:00', '11:00', '12:00'])
    expect(continuousTimeTicks(times, [start, end], 'all', 500, 'auto', 'en-US').values).toEqual([start, end])
  })
})
