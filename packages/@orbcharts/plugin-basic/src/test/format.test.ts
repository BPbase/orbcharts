import { describe, expect, it } from 'vitest'
import { createNumberFormatter, createDateFormatter, resolveNumberFormatParams } from '../utils/format'
import { parseTickFormatValue } from '../utils/d3Utils'

describe('createNumberFormatter', () => {
  it("'auto'：依語系的千分位，最多 2 位小數；小於 1 的小數保留 3 位有效數字", () => {
    expect(createNumberFormatter('auto', 'en-US')(12345678.912)).toBe('12,345,678.91')
    expect(createNumberFormatter('auto', 'zh-TW')(1234.5)).toBe('1,234.5')
    expect(createNumberFormatter('auto', 'de-DE')(1234.5)).toBe('1.234,5')
    expect(createNumberFormatter('auto', 'en-US')(0.000512)).toBe('0.000512')
    expect(createNumberFormatter('auto', 'en-US')(0)).toBe('0')
  })

  it("'compact'：依語系縮寫", () => {
    expect(createNumberFormatter('compact', 'zh-TW')(12345678.9)).toBe('1234.6萬')
    expect(createNumberFormatter('compact', 'en-US')(12345678.9)).toBe('12.3M')
  })

  it("'percent' 與 'integer'", () => {
    expect(createNumberFormatter('percent', 'en-US')(0.256)).toBe('25.6%')
    expect(createNumberFormatter('integer', 'en-US')(1234.56)).toBe('1,235')
  })

  it('d3-format 字串維持英文格式，不受語系影響', () => {
    expect(createNumberFormatter(',.2f', 'de-DE')(1234.5)).toBe('1,234.50')
  })

  it('Intl 物件依語系格式化', () => {
    expect(createNumberFormatter({ style: 'currency', currency: 'USD' }, 'en-US')(12.5)).toBe('$12.50')
  })

  it('函式直接呼叫；非數值輸出空字串', () => {
    expect(createNumberFormatter(v => `#${v}`, 'en-US')(3)).toBe('#3')
    expect(createNumberFormatter('auto', 'en-US')(NaN)).toBe('')
  })

  it('無效的語系退回 en-US', () => {
    expect(createNumberFormatter('auto', 'not a locale!')(1234)).toBe('1,234')
  })

  it('同一組格式與語系重用同一個格式化函式', () => {
    expect(createNumberFormatter('compact', 'en-US')).toBe(createNumberFormatter('compact', 'en-US'))
  })
})

describe('createDateFormatter', () => {
  const date = new Date(2026, 11, 3)
  it("'auto' 依語系輸出日期；d3-time-format 字串", () => {
    expect(createDateFormatter('auto', 'en-US')(date)).toBe('12/3/2026')
    expect(createDateFormatter('%Y-%m-%d', 'en-US')(date)).toBe('2026-12-03')
  })
  it("'auto' 在時間不是午夜時加上時、分", () => {
    expect(createDateFormatter('auto', 'en-US')(new Date(2026, 11, 3, 14, 5))).toBe('12/3/2026, 2:05 PM')
  })
})

describe('resolveNumberFormatParams', () => {
  it('依路徑把格式換成格式化函式，不修改原本的參數', () => {
    const params = { tickFormat: 'auto', xAxis: { tickFormat: 'compact', other: 1 } }
    const resolved = resolveNumberFormatParams(params, ['tickFormat', 'xAxis.tickFormat'], 'zh-TW')
    expect(typeof resolved.tickFormat).toBe('function')
    expect((resolved.xAxis.tickFormat as any)(12345678.9)).toBe('1234.6萬')
    expect(resolved.xAxis.other).toBe(1)
    expect(params.tickFormat).toBe('auto')
  })
})

describe('parseTickFormatValue', () => {
  it('預設格式名稱與 Intl 物件以 en-US 格式化（未經語系解析時）', () => {
    expect(parseTickFormatValue(1234.5, 'auto')).toBe('1,234.5')
    expect(parseTickFormatValue(0.5, { style: 'percent' })).toBe('50%')
  })
})
