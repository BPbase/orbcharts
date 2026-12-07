import { describe, expect, it } from 'vitest'
import { parseTimeValue, formatTimeKey, sortNamesByTime } from '../utils/time'
import { createGridData } from '../chart/createGridData'
import { createSeriesData } from '../chart/createSeriesData'
import { createMultivariateData } from '../chart/createMultivariateData'
import { createEncoding, testTheme } from './fixtures'

describe('parseTimeValue', () => {
  it('只有日期的字串視為當地時間午夜', () => {
    expect(parseTimeValue('2026-12-03')).toBe(new Date(2026, 11, 3).getTime())
    expect(parseTimeValue('2026-12')).toBe(new Date(2026, 11, 1).getTime())
  })

  it('沒有時區的日期時間視為當地時間，帶時區的依其時區', () => {
    expect(parseTimeValue('2026-12-03T14:30')).toBe(new Date(2026, 11, 3, 14, 30).getTime())
    expect(parseTimeValue('2026-12-03 14:30:15.5')).toBe(new Date(2026, 11, 3, 14, 30, 15, 500).getTime())
    expect(parseTimeValue('2026-12-03T14:00:00Z')).toBe(Date.UTC(2026, 11, 3, 14))
    expect(parseTimeValue('2026-12-03T14:00:00+08:00')).toBe(Date.UTC(2026, 11, 3, 6))
    expect(parseTimeValue('2026-12-03T14:00-0530')).toBe(Date.UTC(2026, 11, 3, 19, 30))
  })

  it('Date 物件與 epoch 毫秒', () => {
    expect(parseTimeValue(new Date(2026, 0, 1))).toBe(new Date(2026, 0, 1).getTime())
    expect(parseTimeValue(1700000000000)).toBe(1700000000000)
  })

  it('無法解析的值為 null（不把一般類別誤判為日期）', () => {
    for (const value of ['2024Q1', '1', 'Jan', '2026-13-01', '2026-02-30', '', null, undefined, NaN, new Date('x')]) {
      expect(parseTimeValue(value)).toBeNull()
    }
  })
})

describe('formatTimeKey', () => {
  it('午夜只輸出日期，否則加上時間，可再解析回同一時間', () => {
    const day = new Date(2026, 11, 3).getTime()
    const time = new Date(2026, 11, 3, 9, 5).getTime()
    const seconds = new Date(2026, 11, 3, 9, 5, 7).getTime()
    expect(formatTimeKey(day)).toBe('2026-12-03')
    expect(formatTimeKey(time)).toBe('2026-12-03T09:05')
    expect(formatTimeKey(seconds)).toBe('2026-12-03T09:05:07')
    for (const t of [day, time, seconds]) {
      expect(parseTimeValue(formatTimeKey(t))).toBe(t)
    }
  })
})

describe('sortNamesByTime', () => {
  it('依時間先後排序，無法解析的排在最後', () => {
    expect(sortNamesByTime(['2026-03-01', 'x', '2026-01-15', '2025-12-31'])).toEqual(['2025-12-31', '2026-01-15', '2026-03-01', 'x'])
  })
})

describe('時間類別的資料模型', () => {
  const textCategories = [
    { series: 'A', category: '2026-01-03', value: 3 },
    { series: 'A', category: '2026-01-01', value: 1 },
  ]
  const rawData = [...textCategories,
    { series: 'B', category: new Date(2026, 0, 2), value: 2 }
  ]
  const timeEncoding = createEncoding({ category: { from: 'category', sort: 'time', type: 'time' } })

  it('grid：依時間排序並寫入 categoryTime，Date 物件轉為可讀的類別名稱', () => {
    const [dataset] = createGridData(rawData as any, timeEncoding, testTheme)
    expect(dataset[0].map(d => d.category)).toEqual(['2026-01-01', '2026-01-02', '2026-01-03'])
    for (const series of dataset) {
      expect(series.map(d => d.categoryTime)).toEqual([1, 2, 3].map(day => new Date(2026, 0, day).getTime()))
    }
  })

  it('series、multivariate 也寫入 categoryTime', () => {
    const [series] = createSeriesData(rawData as any, timeEncoding, testTheme)
    expect(series[0].map(d => [d.category, d.categoryTime])).toEqual([
      ['2026-01-01', new Date(2026, 0, 1).getTime()],
      ['2026-01-03', new Date(2026, 0, 3).getTime()]
    ])
    const multivariateRaw = rawData.map(d => ({ ...d, x: d.value, y: d.value }))
    const [multivariate] = createMultivariateData(multivariateRaw as any, timeEncoding, testTheme)
    expect(multivariate[0].map(d => d.categoryTime)).toEqual([1, 3].map(day => new Date(2026, 0, day).getTime()))
  })

  it('預設（type text）categoryTime 為 null，sort time 不改變順序', () => {
    const [dataset] = createGridData(textCategories, createEncoding({ category: { from: 'category', sort: 'time' } }), testTheme)
    expect(dataset[0].map(d => d.category)).toEqual(['2026-01-03', '2026-01-01'])
    expect(dataset[0].map(d => d.categoryTime)).toEqual([null, null])
  })
})

describe('multivariate 的時間維度', () => {
  it("type 'time' 的維度解析為 epoch 毫秒，預設的數字維度不受影響", () => {
    const encoding = createEncoding({
      multivariate: [
        { from: 'start', name: 'start', type: 'time' },
        { from: 'end', name: 'end', type: 'time' },
        { from: 'progress', name: 'progress' }
      ]
    })
    const [dataset] = createMultivariateData([
      { series: 'A', category: 'task1', start: '2026-01-05', end: new Date(2026, 0, 9), progress: 0.5 },
      { series: 'A', category: 'task2', start: 'x', end: 1700000000000, progress: '1' }
    ] as any, encoding, testTheme)
    expect(dataset[0][0].multivariate.map(d => d.value)).toEqual([
      new Date(2026, 0, 5).getTime(),
      new Date(2026, 0, 9).getTime(),
      0.5
    ])
    expect(dataset[0][1].multivariate.map(d => d.value)).toEqual([null, 1700000000000, null])
  })
})
