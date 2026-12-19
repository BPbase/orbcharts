import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createTickRotationFit,
  resolveValueTickValues,
  resolveCategoryTicks,
  tickLabelFootprint,
  resolveDeprecatedNull,
  resolveDeprecatedZero
} from '../utils/autoTicks'

// 文字寬度量測需要 canvas，測試中以「字數 × 字級 × 0.6」近似（vi.mock 會提升到 import 之前執行）
vi.mock('../utils/commonUtils', async importOriginal => ({
  ...(await importOriginal<typeof import('../utils/commonUtils')>()),
  measureTextWidth: (text: string, size: number = 10) => text.length * size * 0.6
}))



it('keeps a fitted rotation when the endpoint title releases space, then resets for a new layout', () => {
  const fit = createTickRotationFit()
  expect([0, -45, -90, -45, -90].map(fit)).toEqual([0, -45, -90, -90, -90])
  expect(createTickRotationFit()(-45)).toBe(-45)
})

describe('tickLabelFootprint', () => {
  it('水平軸不旋轉時為最長文字寬度加間距', () => {
    expect(tickLabelFootprint({ texts: ['ab', 'abcd'], fontSizePx: 10, rotate: 0, isVerticalAxis: false })).toBe(4 * 6 + 8)
  })

  it('直立軸不旋轉時為文字高度（含多行）加間距', () => {
    expect(tickLabelFootprint({ texts: ['a\nb'], fontSizePx: 10, rotate: 0, isVerticalAxis: true })).toBe(20 + 8)
  })

  it('水平軸 -90° 時只需要字高', () => {
    expect(tickLabelFootprint({ texts: ['a very long label'], fontSizePx: 10, rotate: -90, isVerticalAxis: false })).toBe(10 + 8)
  })
})

describe('resolveValueTickValues', () => {
  const base = { domain: [0, 100], format: (v: number) => String(v), fontSizePx: 10, rotate: 0, isVerticalAxis: false }

  it('指定數量時同 d3 scale.ticks(n)', () => {
    expect(resolveValueTickValues({ ...base, ticks: 5, axisLength: 500 })).toEqual([0, 20, 40, 60, 80, 100])
  })

  it("'auto' 在空間足夠時使用最多刻度", () => {
    expect(resolveValueTickValues({ ...base, ticks: 'auto', axisLength: 1000 })).toHaveLength(11)
  })

  it("'auto' 在空間不足時減少刻度，相鄰文字不重疊", () => {
    const axisLength = 120
    const values = resolveValueTickValues({ ...base, ticks: 'auto', axisLength })
    expect(values.length).toBeLessThan(11)
    const spacing = (values[1] - values[0]) / 100 * axisLength
    expect(tickLabelFootprint({ texts: values.map(String), fontSizePx: 10, rotate: 0, isVerticalAxis: false })).toBeLessThanOrEqual(spacing)
  })
})

describe('resolveCategoryTicks', () => {
  const labelTexts = Array.from({ length: 10 }, (_, i) => `Category ${i}`)
  const base = { scaleDomain: [-0.5, 9.5], labelTexts, fontSizePx: 10, isVerticalAxis: false }

  it("'all' + 指定角度：顯示所有類別且不改角度", () => {
    expect(resolveCategoryTicks({ ...base, ticks: 'all', rotate: 30, axisLength: 100 })).toEqual({
      tickValues: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
      rotate: 30
    })
  })

  it("'all' + 'auto' 角度：空間足夠時不旋轉", () => {
    expect(resolveCategoryTicks({ ...base, ticks: 'all', rotate: 'auto', axisLength: 2000 }).rotate).toBe(0)
  })

  it("'all' + 'auto' 角度：空間不足時依序嘗試 -45°、-90°", () => {
    // 每個類別 30px：文字寬 60px 放不下；-45° 需要約 22px 放得下
    expect(resolveCategoryTicks({ ...base, ticks: 'all', rotate: 'auto', axisLength: 300 }).rotate).toBe(-45)
    // 每個類別 16px：-45° 放不下，-90° 只需 18px，仍放不下時取最後一個候選角度
    expect(resolveCategoryTicks({ ...base, ticks: 'all', rotate: 'auto', axisLength: 160 }).rotate).toBe(-90)
  })

  it("直立軸的 'auto' 角度視為 0", () => {
    expect(resolveCategoryTicks({ ...base, isVerticalAxis: true, ticks: 'all', rotate: 'auto', axisLength: 50 }).rotate).toBe(0)
  })

  it("ticks 'auto'：不旋轉，每隔 k 個顯示一個", () => {
    const { tickValues, rotate } = resolveCategoryTicks({ ...base, ticks: 'auto', rotate: 'auto', axisLength: 300 })
    expect(rotate).toBe(0)
    expect(tickValues).toEqual([0, 3, 6, 9])
  })
})

describe('null / 0 相容', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  it("null 視同 'auto'，其他值不變", () => {
    expect(resolveDeprecatedNull(null, 'Test', 'ticksA')).toBe('auto')
    expect(resolveDeprecatedNull(5, 'Test', 'ticksA')).toBe(5)
  })

  it("0 視同 'auto'", () => {
    expect(resolveDeprecatedZero(0, 'Test', 'barWidthA')).toBe('auto')
    expect(resolveDeprecatedZero(12, 'Test', 'barWidthA')).toBe(12)
  })
})
