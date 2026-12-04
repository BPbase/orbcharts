import * as d3 from 'd3'
import { combineLatest, map, shareReplay, Observable } from 'rxjs'
import type { NumberFormat, DateFormat } from '../types/PluginParams'

// 數字與日期的格式化工具：依圖表語系（context.locale$）建立格式化函式。
// Intl 物件建立成本較高，同一組（格式、語系）的格式化函式會快取重用。

const NUMBER_PRESETS: Record<string, Intl.NumberFormatOptions> = {
  auto: { maximumFractionDigits: 2 },
  compact: { notation: 'compact', maximumFractionDigits: 1 },
  percent: { style: 'percent', maximumFractionDigits: 1 },
  integer: { maximumFractionDigits: 0 }
}

const CACHE_LIMIT = 200
const numberFormatterCache = new Map<string, (value: number) => string>()
const dateFormatterCache = new Map<string, (date: Date) => string>()

function remember<T> (cache: Map<string, T>, key: string, create: () => T): T {
  let value = cache.get(key)
  if (value === undefined) {
    if (cache.size >= CACHE_LIMIT) {
      cache.clear()
    }
    value = create()
    cache.set(key, value)
  }
  return value
}

function createIntlNumberFormatter (options: Intl.NumberFormatOptions, locale: string): (value: number) => string {
  let intl: Intl.NumberFormat
  try {
    intl = new Intl.NumberFormat(locale, options)
  } catch (e) {
    intl = new Intl.NumberFormat('en-US', options)
  }
  return (value: number) => intl.format(value)
}

/** 判斷字串是否為數字的預設格式名稱 */
export function isNumberFormatPreset (format: unknown): format is 'auto' | 'compact' | 'percent' | 'integer' {
  return typeof format === 'string' && Object.prototype.hasOwnProperty.call(NUMBER_PRESETS, format)
}

/**
 * 建立數字格式化函式。null、NaN 等非數值輸出空字串（函式格式則原樣交給函式處理）
 */
export function createNumberFormatter (format: NumberFormat, locale: string = 'en-US'): (value: number) => string {
  if (typeof format === 'function') {
    return (value: number) => String(format(value) ?? '')
  }
  const key = `${locale}|${typeof format === 'string' ? format : JSON.stringify(format)}`
  return remember(numberFormatterCache, key, () => {
    let formatValue: (value: number) => string
    if (format === 'auto') {
      // 'auto'：絕對值 1 以上最多 2 位小數；小於 1 的小數保留 3 位有效數字（避免 0.0005 顯示為 0）
      const large = createIntlNumberFormatter(NUMBER_PRESETS.auto, locale)
      const small = createIntlNumberFormatter({ maximumSignificantDigits: 3 }, locale)
      formatValue = (value: number) => value !== 0 && Math.abs(value) < 1 ? small(value) : large(value)
    } else if (isNumberFormatPreset(format)) {
      formatValue = createIntlNumberFormatter(NUMBER_PRESETS[format], locale)
    } else if (typeof format === 'string') {
      // d3-format 格式字串：維持英文格式（不受語系影響），避免既有設定的輸出改變
      const d3Format = d3.format(format)
      formatValue = (value: number) => d3Format(value)
    } else {
      formatValue = createIntlNumberFormatter(format, locale)
    }
    return (value: number) => {
      const number = typeof value === 'number' ? value : Number(value)
      return Number.isFinite(number) ? formatValue(number) : ''
    }
  })
}

/**
 * 建立日期格式化函式（'auto' 依語系輸出年、月、日；時間不是午夜時再加上時、分）
 */
export function createDateFormatter (format: DateFormat, locale: string = 'en-US'): (date: Date) => string {
  if (typeof format === 'function') {
    return format
  }
  const key = `${locale}|${typeof format === 'string' ? format : JSON.stringify(format)}`
  return remember(dateFormatterCache, key, () => {
    if (typeof format === 'string' && format !== 'auto') {
      return d3.timeFormat(format)
    }
    const createIntl = (options: Intl.DateTimeFormatOptions) => {
      try {
        return new Intl.DateTimeFormat(locale, options)
      } catch (e) {
        return new Intl.DateTimeFormat('en-US', options)
      }
    }
    if (format === 'auto') {
      const dateIntl = createIntl({ year: 'numeric', month: 'numeric', day: 'numeric' })
      const dateTimeIntl = createIntl({ year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })
      return (date: Date) => date.getHours() || date.getMinutes() || date.getSeconds()
        ? dateTimeIntl.format(date)
        : dateIntl.format(date)
    }
    const intl = createIntl(format as Intl.DateTimeFormatOptions)
    return (date: Date) => intl.format(date)
  })
}

/**
 * 將參數中指定路徑的數字格式（例如 'tickFormat'、'xAxis.tickFormat'）換成依語系建立的格式化函式，
 * 讓既有以函式呼叫格式的繪製程式不需修改即可支援 'auto'、Intl 物件等寫法
 */
export function resolveNumberFormatParams<T extends Record<string, any>> (params: T, paths: string[], locale: string): T {
  const result: any = { ...params }
  for (const path of paths) {
    const keys = path.split('.')
    let target = result
    for (let i = 0; i < keys.length - 1; i++) {
      if (target[keys[i]] == null || typeof target[keys[i]] !== 'object') {
        target = null
        break
      }
      target[keys[i]] = { ...target[keys[i]] }
      target = target[keys[i]]
    }
    const lastKey = keys[keys.length - 1]
    if (target && target[lastKey] !== undefined) {
      target[lastKey] = createNumberFormatter(target[lastKey], locale)
    }
  }
  return result as T
}

/**
 * 將參數資料流中的數字格式依圖表語系解析（見 resolveNumberFormatParams），語系或參數改變時重新解析
 */
export function withNumberFormats<T extends Record<string, any>> (params$: Observable<T>, locale$: Observable<string>, paths: string[]): Observable<T> {
  return combineLatest([params$, locale$]).pipe(
    map(([params, locale]) => resolveNumberFormatParams(params, paths, locale)),
    shareReplay(1)
  )
}
