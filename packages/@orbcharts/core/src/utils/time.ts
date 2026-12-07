import type { Encoding } from '../types'

/**
 * 時間類別（encoding.category.type 為 'time'）的解析工具。
 * 時間一律以 epoch 毫秒表示；無法解析時為 null。
 */

// ISO 8601：日期，或日期 + 時間（可省略秒、毫秒），可帶時區（Z 或 ±hh:mm）
const ISO_PATTERN = /^(\d{4})-(\d{2})(?:-(\d{2}))?(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:?\d{2})?)?$/

/**
 * 將類別值解析為時間（epoch 毫秒）。
 * - Date 物件、數字（epoch 毫秒）
 * - ISO 8601 字串：只有日期（'2026-12-03'、'2026-12'）或沒有時區的日期時間視為**當地時間**；
 *   帶時區（'Z'、'+08:00'）的依其時區
 * 其他字串不解析（避免 '2024Q1'、'1' 等類別被誤判為日期），回傳 null。
 */
export function parseTimeValue (value: unknown): number | null {
  if (value instanceof Date) {
    const time = value.getTime()
    return Number.isFinite(time) ? time : null
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null
  }
  if (typeof value !== 'string') {
    return null
  }
  const match = ISO_PATTERN.exec(value.trim())
  if (!match) {
    return null
  }
  const [, y, mo, d, h, mi, s, ms, zone] = match
  const year = Number(y)
  const month = Number(mo) - 1
  const day = d ? Number(d) : 1
  const hour = h ? Number(h) : 0
  const minute = mi ? Number(mi) : 0
  const second = s ? Number(s) : 0
  const milli = ms ? Number(ms.padEnd(3, '0')) : 0
  if (month < 0 || month > 11 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
    return null
  }
  if (zone) {
    const utc = Date.UTC(year, month, day, hour, minute, second, milli)
    if (zone === 'Z') {
      return utc
    }
    const sign = zone[0] === '-' ? -1 : 1
    const digits = zone.slice(1).replace(':', '')
    const offset = sign * (Number(digits.slice(0, 2)) * 60 + Number(digits.slice(2, 4)))
    return utc - offset * 60000
  }
  const date = new Date(year, month, day, hour, minute, second, milli)
  // 日期溢位（例如 2月30日）視為無效
  if (date.getMonth() !== month) {
    return null
  }
  return date.getTime()
}

const pad = (n: number, length = 2) => String(n).padStart(length, '0')

/**
 * 將時間轉成類別名稱（當地時間）：午夜為 'YYYY-MM-DD'，否則 'YYYY-MM-DDTHH:mm'（有秒時加上 ':ss'）。
 * 用於類別值是 Date 物件或數字時，產生可讀且可再解析回同一時間的類別名稱。
 */
export function formatTimeKey (time: number): string {
  const date = new Date(time)
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  const hours = date.getHours()
  const minutes = date.getMinutes()
  const seconds = date.getSeconds()
  const millis = date.getMilliseconds()
  if (!hours && !minutes && !seconds && !millis) {
    return day
  }
  let text = `${day}T${pad(hours)}:${pad(minutes)}`
  if (seconds || millis) {
    text += `:${pad(seconds)}`
  }
  if (millis) {
    text += `.${pad(millis, 3)}`
  }
  return text
}

/** 依時間先後排序類別名稱；無法解析的排在最後並保持原順序 */
export function sortNamesByTime (names: string[]): string[] {
  return names
    .map((name, index) => ({ name, index, time: parseTimeValue(name) }))
    .sort((a, b) => {
      if (a.time === null && b.time === null) return a.index - b.index
      if (a.time === null) return 1
      if (b.time === null) return -1
      return a.time - b.time || a.index - b.index
    })
    .map(d => d.name)
}

/** 類別是否宣告為時間 */
export function isTimeCategory (encoding: Pick<Encoding, 'category'>): boolean {
  return encoding.category.type === 'time'
}

/**
 * 寫入每筆資料的 categoryTime：類別為時間時為解析後的 epoch 毫秒（無法解析為 null），否則為 null。
 * 同一個類別名稱只解析一次。
 */
export function applyCategoryTime<T extends { category: string, categoryTime?: number | null }> (
  data: T[][],
  encoding: Pick<Encoding, 'category'>
): void {
  const isTime = isTimeCategory(encoding)
  const cache = new Map<string, number | null>()
  data.forEach(group => group.forEach(datum => {
    if (!isTime) {
      datum.categoryTime = null
      return
    }
    if (!cache.has(datum.category)) {
      cache.set(datum.category, parseTimeValue(datum.category))
    }
    datum.categoryTime = cache.get(datum.category)!
  }))
}
