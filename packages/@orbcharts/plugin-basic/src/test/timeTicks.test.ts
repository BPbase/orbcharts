import { describe, expect, it, vi } from 'vitest'
import * as d3 from 'd3'
// 文字寬度量測需要 canvas，測試中以「字數 × 字級 × 0.6」近似
vi.mock('../utils/commonUtils', async importOriginal => ({
  ...(await importOriginal<typeof import('../utils/commonUtils')>()),
  measureTextWidth: (text: string, size: number = 10) => text.length * size * 0.6
}))

import { findTimeBoundaryIndexes, formatTimeTickLabels, minTimeGap, resolveTimeCategoryTicks } from '../utils/timeTicks'

// 2026 年的交易日（週一到週五）
function weekdays (from: Date, to: Date): number[] {
  return d3.timeDay.range(from, to)
    .filter(d => d.getDay() !== 0 && d.getDay() !== 6)
    .map(d => d.getTime())
}

const baseArgs = {
  rotate: 'auto' as const,
  fontSizePx: 12,
  isVerticalAxis: false,
  format: 'auto' as const,
  locale: 'en-US'
}

describe('findTimeBoundaryIndexes', () => {
  it('刻度落在邊界之後的第一筆資料；第一筆只在剛好落在邊界上時才是刻度', () => {
    const times = weekdays(new Date(2026, 0, 1), new Date(2026, 3, 1))
    const indexes = findTimeBoundaryIndexes(times, d3.timeMonth)
    // 1/1 是週四且剛好是月初；2/1、3/1 是週日，刻度落在 2/2、3/2（週一）
    expect(indexes.map(i => new Date(times[i]).toDateString())).toEqual([
      new Date(2026, 0, 1).toDateString(),
      new Date(2026, 1, 2).toDateString(),
      new Date(2026, 2, 2).toDateString()
    ])
    const fromMid = times.slice(5)
    expect(findTimeBoundaryIndexes(fromMid, d3.timeMonth).map(i => new Date(fromMid[i]).getMonth())).toEqual([1, 2])
  })

  it('略過無法解析的時間（null）', () => {
    const times = [new Date(2026, 0, 30).getTime(), null, new Date(2026, 1, 3).getTime()]
    expect(findTimeBoundaryIndexes(times, d3.timeMonth)).toEqual([2])
  })
})

describe('minTimeGap', () => {
  it('相鄰資料的最小間隔', () => {
    expect(minTimeGap([0, 10, 15, null, 40])).toBe(5)
    expect(minTimeGap([0])).toBeNull()
  })
})

describe('formatTimeTickLabels', () => {
  it('第一個刻度與跨年的刻度加上年份', () => {
    const times = [new Date(2025, 10, 1), new Date(2025, 11, 1), new Date(2026, 0, 1)].map(d => d.getTime())
    expect(formatTimeTickLabels(times, 'month', 'en-US')).toEqual(['Nov 2025', 'Dec', 'Jan 2026'])
    expect(formatTimeTickLabels(times, 'month', 'zh-TW')).toEqual(['2025年11月', '12月', '2026年1月'])
  })

  it('時刻刻度跨日時改顯示日期', () => {
    const times = [new Date(2026, 0, 5, 9), new Date(2026, 0, 5, 12), new Date(2026, 0, 6, 9)].map(d => d.getTime())
    const labels = formatTimeTickLabels(times, 'hour', 'en-US')
    expect(labels[0]).toBe('Jan 5')
    expect(labels[1]).toMatch(/^12:00/)
    expect(labels[2]).toBe('Jan 6')
  })

  it('季度', () => {
    const times = [new Date(2025, 9, 1), new Date(2026, 0, 1), new Date(2026, 3, 1)].map(d => d.getTime())
    expect(formatTimeTickLabels(times, 'quarter', 'en-US')).toEqual(['2025 Q4', '2026 Q1', 'Q2'])
  })
})

describe('resolveTimeCategoryTicks', () => {
  const times = weekdays(new Date(2025, 0, 1), new Date(2027, 0, 1))

  it("ticks 'auto'：軸長不同時選擇不同的時間單位，刻度不重疊", () => {
    const scaleDomain = [0, times.length - 1]
    const wide = resolveTimeCategoryTicks({ ...baseArgs, ticks: 'auto', scaleDomain, times, axisLength: 2000 })
    const narrow = resolveTimeCategoryTicks({ ...baseArgs, ticks: 'auto', scaleDomain, times, axisLength: 300 })
    expect(wide.tickValues.length).toBeGreaterThan(narrow.tickValues.length)
    expect(wide.rotate).toBe(0)
    // 窄的軸：以年或季為刻度
    expect(narrow.labels.some(label => /2026/.test(label))).toBe(true)
    expect(narrow.tickValues.length).toBeLessThanOrEqual(8)
  })

  it('縮放後換成較細的單位', () => {
    const start = times.findIndex(t => t >= new Date(2026, 2, 1).getTime())
    const ticks = resolveTimeCategoryTicks({ ...baseArgs, ticks: 'auto', scaleDomain: [start, start + 20], times, axisLength: 800 })
    // 一個月內的資料：以日或週為刻度，標籤為「月 日」
    expect(ticks.labels.every(label => /^(Mar|Apr|2026|Mar \d+, 2026)/.test(label))).toBe(true)
    expect(ticks.tickValues.length).toBeGreaterThan(2)
    ticks.tickValues.forEach(i => expect(i).toBeGreaterThanOrEqual(start))
  })

  it('不會選擇比資料間隔還細的單位', () => {
    const monthly = d3.timeMonth.range(new Date(2026, 0, 1), new Date(2026, 6, 1)).map(d => d.getTime())
    const ticks = resolveTimeCategoryTicks({ ...baseArgs, ticks: 'auto', scaleDomain: [0, monthly.length - 1], times: monthly, axisLength: 2000 })
    expect(ticks.tickValues).toEqual([0, 1, 2, 3, 4, 5])
    expect(ticks.labels).toEqual(['Jan 2026', 'Feb', 'Mar', 'Apr', 'May', 'Jun'])
  })

  it('ticks { every } 指定時間間隔', () => {
    const ticks = resolveTimeCategoryTicks({ ...baseArgs, ticks: { every: 'month', step: 3 }, scaleDomain: [0, times.length - 1], times, axisLength: 2000 })
    expect(ticks.tickValues.map(i => new Date(times[i]).getMonth())).toEqual([0, 3, 6, 9, 0, 3, 6, 9])
  })

  it("ticks 'all' 且 tickTextRotate 'auto'：空間不足時旋轉（同文字類別）", () => {
    const days = weekdays(new Date(2026, 0, 1), new Date(2026, 1, 15)).slice(0, 30)
    const scaleDomain = [-0.5, days.length - 0.5]
    const wide = resolveTimeCategoryTicks({ ...baseArgs, ticks: 'all', scaleDomain, times: days, axisLength: 3000 })
    const narrow = resolveTimeCategoryTicks({ ...baseArgs, ticks: 'all', scaleDomain, times: days, axisLength: 600 })
    expect(wide.rotate).toBe(0)
    expect(narrow.rotate).toBeLessThan(0)
    expect(narrow.tickValues.length).toBe(days.length)
    // 指定角度時不自動旋轉
    expect(resolveTimeCategoryTicks({ ...baseArgs, rotate: 0, ticks: 'all', scaleDomain, times: days, axisLength: 600 }).rotate).toBe(0)
  })

  it('tickFormat 使用 d3-time-format 字串', () => {
    const monthly = d3.timeMonth.range(new Date(2026, 0, 1), new Date(2026, 3, 1)).map(d => d.getTime())
    const ticks = resolveTimeCategoryTicks({ ...baseArgs, ticks: 'all', format: '%Y/%m', scaleDomain: [0, 2], times: monthly, axisLength: 2000 })
    expect(ticks.labels).toEqual(['2026/01', '2026/02', '2026/03'])
  })
})
