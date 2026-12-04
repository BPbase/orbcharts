import * as d3 from 'd3'
import type { DateFormat } from '../types/PluginParams'
import { createDateFormatter } from './format'
import { tickLabelFootprint, AUTO_ROTATE_CANDIDATES } from './autoTicks'

// 時間類別軸（encoding.category.type 為 'time'）的刻度：資料依類別索引等距排列（跳過沒有資料的時間），
// 刻度落在每個時間邊界之後的第一筆資料（例如每月第一個交易日），標籤依刻度單位與語系格式化。

/** 使用者可指定的刻度時間單位 */
export type TimeUnit = 'year' | 'quarter' | 'month' | 'week' | 'day' | 'hour' | 'minute' | 'second'

/** 刻度間隔：時間單位，step 為幾個單位一個刻度（預設 1） */
export interface TimeTicksEvery {
  every: TimeUnit
  step?: number
}

interface TimeTickInterval {
  unit: TimeUnit
  step: number
  // 名目長度（毫秒），用於排除比資料間隔還細的單位
  duration: number
  interval: d3.TimeInterval
}

const SECOND = 1000
const MINUTE = SECOND * 60
const HOUR = MINUTE * 60
const DAY = HOUR * 24
const WEEK = DAY * 7
const MONTH = DAY * 30
const YEAR = DAY * 365

const UNIT_DURATION: Record<TimeUnit, number> = {
  second: SECOND,
  minute: MINUTE,
  hour: HOUR,
  day: DAY,
  week: WEEK,
  month: MONTH,
  quarter: MONTH * 3,
  year: YEAR
}

export const TIME_UNITS: TimeUnit[] = ['year', 'quarter', 'month', 'week', 'day', 'hour', 'minute', 'second']

function unitInterval (unit: TimeUnit, step: number): d3.TimeInterval {
  const base: Record<TimeUnit, d3.CountableTimeInterval> = {
    second: d3.timeSecond,
    minute: d3.timeMinute,
    hour: d3.timeHour,
    day: d3.timeDay,
    week: d3.timeMonday,
    month: d3.timeMonth,
    quarter: d3.timeMonth,
    year: d3.timeYear
  }
  const count = (unit === 'quarter' ? 3 : 1) * Math.max(1, Math.floor(step))
  return count === 1 ? base[unit] : (base[unit].every(count) ?? base[unit])
}

function createInterval (unit: TimeUnit, step = 1): TimeTickInterval {
  return { unit, step, duration: UNIT_DURATION[unit] * step, interval: unitInterval(unit, step) }
}

// 'auto' 依序嘗試的刻度間隔（細 → 粗）
const AUTO_INTERVALS: TimeTickInterval[] = [
  createInterval('second'),
  createInterval('second', 5),
  createInterval('second', 15),
  createInterval('second', 30),
  createInterval('minute'),
  createInterval('minute', 5),
  createInterval('minute', 15),
  createInterval('minute', 30),
  createInterval('hour'),
  createInterval('hour', 3),
  createInterval('hour', 6),
  createInterval('hour', 12),
  createInterval('day'),
  createInterval('week'),
  createInterval('month'),
  createInterval('quarter'),
  createInterval('month', 6),
  createInterval('year'),
  createInterval('year', 2),
  createInterval('year', 5),
  createInterval('year', 10),
  createInterval('year', 25),
  createInterval('year', 50),
  createInterval('year', 100)
]

// 資料間隔容許誤差（例如日光節約時間的 23 小時、2 月的 28 天仍視為一天、一個月）
const DURATION_TOLERANCE = 0.9

/** 相鄰兩筆時間的最小間隔（毫秒），用於判斷資料的時間粒度；不到兩筆時為 null */
export function minTimeGap (times: (number | null)[]): number | null {
  let prev: number | null = null
  let min = Infinity
  for (const time of times) {
    if (time === null) continue
    if (prev !== null && time > prev) {
      min = Math.min(min, time - prev)
    }
    prev = time
  }
  return Number.isFinite(min) ? min : null
}

/**
 * 依刻度間隔找出刻度的類別索引：時間跨過邊界後的第一筆資料（與前一筆有時間的資料不在同一個區間）。
 * 第一筆資料只在剛好落在邊界上時才是刻度（避免與下一個邊界的刻度擠在一起）。
 */
export function findTimeBoundaryIndexes (times: (number | null)[], interval: d3.TimeInterval, range: [number, number] = [0, times.length - 1]): number[] {
  const indexes: number[] = []
  let prevKey: number | null = null
  const keyOf = (time: number) => interval.floor(new Date(time)).getTime()
  for (let i = 0; i <= Math.min(range[1], times.length - 1); i++) {
    const time = times[i]
    if (time === null) continue
    const key = keyOf(time)
    const isBoundary = prevKey === null ? key === time : key !== prevKey
    if (isBoundary && i >= range[0]) {
      indexes.push(i)
    }
    prevKey = key
  }
  return indexes
}

// -- 標籤 --

const sameYear = (a: Date, b: Date) => a.getFullYear() === b.getFullYear()
const sameDay = (a: Date, b: Date) => sameYear(a, b) && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()

function intlFormat (locale: string, options: Intl.DateTimeFormatOptions) {
  return createDateFormatter(options as DateFormat, locale)
}

/**
 * 依刻度單位與語系格式化刻度標籤（'auto'）：
 * 第一個刻度與跨到上一層單位的刻度顯示較完整的格式（例如月份刻度跨年時加上年份、時刻刻度跨日時改顯示日期）
 */
export function formatTimeTickLabels (times: number[], unit: TimeUnit, locale: string): string[] {
  const year = intlFormat(locale, { year: 'numeric' })
  const month = intlFormat(locale, { month: 'short' })
  const yearMonth = intlFormat(locale, { year: 'numeric', month: 'short' })
  const monthDay = intlFormat(locale, { month: 'short', day: 'numeric' })
  const yearMonthDay = intlFormat(locale, { year: 'numeric', month: 'short', day: 'numeric' })
  const hourMinute = intlFormat(locale, { hour: 'numeric', minute: '2-digit' })
  const hourMinuteSecond = intlFormat(locale, { hour: 'numeric', minute: '2-digit', second: '2-digit' })

  return times.map((time, i) => {
    const date = new Date(time)
    const prev = i > 0 ? new Date(times[i - 1]) : null
    switch (unit) {
      case 'year':
        return year(date)
      case 'quarter': {
        const quarter = `Q${Math.floor(date.getMonth() / 3) + 1}`
        return !prev || !sameYear(prev, date) ? `${year(date)} ${quarter}` : quarter
      }
      case 'month':
        return !prev || !sameYear(prev, date) ? yearMonth(date) : month(date)
      case 'week':
      case 'day':
        return !prev || !sameYear(prev, date) ? yearMonthDay(date) : monthDay(date)
      case 'hour':
      case 'minute':
        return !prev || !sameDay(prev, date) ? monthDay(date) : hourMinute(date)
      case 'second':
        return !prev || !sameDay(prev, date) ? monthDay(date) : hourMinuteSecond(date)
    }
  })
}

function formatLabels (times: number[], unit: TimeUnit, format: DateFormat, locale: string): string[] {
  if (format === 'auto') {
    return formatTimeTickLabels(times, unit, locale)
  }
  const formatter = createDateFormatter(format, locale)
  return times.map(time => String(formatter(new Date(time)) ?? ''))
}

/** 資料時間粒度對應的最細單位（ticks 為 'all'、數字時用於決定標籤格式） */
function granularityUnit (gap: number | null): TimeUnit {
  if (gap === null) return 'day'
  const unit = [...TIME_UNITS].find(unit => gap >= UNIT_DURATION[unit] * DURATION_TOLERANCE)
  return unit ?? 'second'
}

/**
 * 時間類別軸的刻度與標籤
 * - ticks 'auto'：從細到粗嘗試時間間隔（略過比資料間隔還細的），取第一個「相鄰刻度標籤不重疊」的；
 *   都放不下時用最粗的間隔並每隔幾個刻度顯示一個
 * - ticks { every, step }：指定時間間隔
 * - ticks 'all'、number：同文字類別（依類別索引），標籤依資料的時間粒度格式化
 */
export function resolveTimeCategoryTicks ({ ticks, rotate, scaleDomain, times, axisLength, fontSizePx, isVerticalAxis, format, locale }: {
  ticks: number | 'auto' | 'all' | TimeTicksEvery
  rotate: number | 'auto'
  scaleDomain: [number, number] | number[] // 含 scalePadding 的索引範圍
  times: (number | null)[] // 每個類別的時間（依索引）
  axisLength: number
  fontSizePx: number
  isVerticalAxis: boolean
  format: DateFormat
  locale: string
}): { tickValues: number[], rotate: number, labels: string[] } {
  const domainMin = scaleDomain[0]
  const domainMax = scaleDomain[scaleDomain.length - 1]
  const domainSpan = Math.abs(domainMax - domainMin) || 1
  const categorySpacing = axisLength / domainSpan
  const visibleRange: [number, number] = [Math.max(0, Math.ceil(domainMin)), Math.min(times.length - 1, Math.floor(domainMax))]
  const angle = typeof rotate === 'number' ? rotate : 0
  const gap = minTimeGap(times)

  const build = (tickValues: number[], unit: TimeUnit) => {
    const tickTimes = tickValues.map(i => times[i] as number)
    return { tickValues, rotate: angle, labels: formatLabels(tickTimes, unit, format, locale) }
  }
  // 相鄰兩個刻度的標籤各佔一半的間距（標籤長短不一，例如跨年的刻度帶有年份），逐對檢查是否重疊
  const fits = (tickValues: number[], labels: string[], rotateAngle: number = angle) => {
    if (tickValues.length <= 1) return true
    const footprints = labels.map(text => tickLabelFootprint({ texts: [text], fontSizePx, rotate: rotateAngle, isVerticalAxis }))
    return tickValues.every((value, i) => i === 0
      || (footprints[i - 1] + footprints[i]) / 2 <= (value - tickValues[i - 1]) * categorySpacing)
  }

  // 指定時間間隔
  if (typeof ticks === 'object' && ticks !== null) {
    const { interval } = createInterval(ticks.every, ticks.step ?? 1)
    return build(findTimeBoundaryIndexes(times, interval, visibleRange), ticks.every)
  }

  // 'all'、number：依類別索引
  if (ticks === 'all' || typeof ticks === 'number') {
    const visibleIndexes: number[] = []
    for (let i = visibleRange[0]; i <= visibleRange[1]; i++) {
      if (times[i] !== null) visibleIndexes.push(i)
    }
    const tickValues = ticks === 'all'
      ? visibleIndexes
      : d3.scaleLinear()
          .domain([domainMin, domainMax])
          .ticks(Math.min(ticks, visibleIndexes.length))
          .filter(v => Number.isInteger(v) && v >= 0 && v < times.length && times[v] !== null)
    const result = build(tickValues, granularityUnit(gap))
    // tickTextRotate 'auto'：同文字類別，依序嘗試 0° → -45° → -90°，取第一個放得下的角度（直立的軸不旋轉）
    if (rotate === 'auto' && !isVerticalAxis && result.tickValues.length > 1) {
      const fitAngle = AUTO_ROTATE_CANDIDATES.find(candidate => fits(result.tickValues, result.labels, candidate))
        ?? AUTO_ROTATE_CANDIDATES[AUTO_ROTATE_CANDIDATES.length - 1]
      return { ...result, rotate: fitAngle }
    }
    return result
  }

  // 'auto'
  const candidates = AUTO_INTERVALS.filter(c => gap === null || c.duration >= gap * DURATION_TOLERANCE)
  let last: { tickValues: number[], rotate: number, labels: string[] } | null = null
  for (const candidate of candidates) {
    const tickValues = findTimeBoundaryIndexes(times, candidate.interval, visibleRange)
    if (!tickValues.length) {
      continue
    }
    const result = build(tickValues, candidate.unit)
    if (fits(result.tickValues, result.labels)) {
      return result
    }
    last = result
  }
  if (!last) {
    // 可見範圍內沒有任何邊界（例如只有一筆資料）：顯示第一筆
    const first = times.findIndex((time, i) => time !== null && i >= visibleRange[0] && i <= visibleRange[1])
    return first < 0 ? { tickValues: [], rotate: angle, labels: [] } : build([first], granularityUnit(gap))
  }
  // 最粗的間隔仍放不下：每隔 k 個刻度顯示一個
  const footprint = tickLabelFootprint({ texts: last.labels, fontSizePx, rotate: angle, isVerticalAxis })
  const minIndexGap = last.tickValues.reduce((min, v, i) => i === 0 ? min : Math.min(min, v - last!.tickValues[i - 1]), Infinity)
  const step = Math.max(1, Math.ceil(footprint / (minIndexGap * categorySpacing)))
  const keep = last.tickValues.map((_, i) => i % step === 0)
  return {
    tickValues: last.tickValues.filter((_, i) => keep[i]),
    rotate: angle,
    labels: last.labels.filter((_, i) => keep[i])
  }
}

/** 連續軸使用實際時間邊界；只有 all 與指定數量的資料刻度需要取樣本時間。 */
export function continuousTimeTicks(times: (number | null)[], domain: [number, number],
  ticks: 'auto' | 'all' | number | TimeTicksEvery, axisLength: number, format: DateFormat, locale: string) {
  const scale = d3.scaleTime().domain(domain)
  const samples = Array.from(new Set(times.filter((t): t is number => t != null && t >= domain[0] && t <= domain[1]))).sort((a, b) => a - b)
  let values: number[]
  if (!times.some(t => t != null)) values = []
  else if (ticks === 'all') values = samples
  else if (typeof ticks === 'number') {
    const count = Math.min(samples.length, Math.max(0, Math.floor(ticks)))
    values = Array.from({ length: count }, (_, i) => samples[Math.round(i * (samples.length - 1) / Math.max(1, count - 1))])
  } else if (typeof ticks === 'object') {
    // 以實際刻度數為限，長時間範圍仍可指定較大的 step。
    const interval = unitInterval(ticks.every, ticks.step ?? 1)
    values = []
    let tick = interval.ceil(new Date(domain[0]))
    if (+tick < domain[0]) tick = interval.offset(tick, 1)
    while (+tick <= domain[1] && values.length <= 10000) {
      values.push(+tick)
      tick = interval.offset(tick, 1)
    }
    if (values.length > 10000) {
      const candidates = scale.ticks(Math.max(1, Math.floor(axisLength / 100)))
      values = Array.from(new Set(candidates.map(d => +interval.floor(d)))).filter(t => t >= domain[0])
    }
  } else {
    values = scale.ticks(Math.max(1, Math.floor(axisLength / 100))).map(Number)
  }
  const gap = minTimeGap(values) ?? domain[1] - domain[0]
  const unit = typeof ticks === 'object' ? ticks.every : granularityUnit(gap)
  const labelFormat = format === 'auto' && gap < 1000
    ? { hour: 'numeric', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3 } as const : format
  return { values, labels: formatLabels(values, unit, labelFormat, locale) }
}
