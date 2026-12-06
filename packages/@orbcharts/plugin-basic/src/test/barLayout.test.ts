import { describe, expect, it } from 'vitest'
import { groupedBarLayout } from '../baseLayers/BaseBar'
import { calcAutoBarWidth, resolveBarPadding, AUTO_BAR_GROUP_PADDING_MAX, getVisibleSeriesLabels } from '../utils/barLayout'

// 軸長 730px，類別寬度 = 730 / (類別數 - 1)（縮放前的座標）
const AXIS = 730
const bar = (groupAmount: number, barAmountOfGroup: number, barGroupPadding: number | 'auto' = 'auto') => calcAutoBarWidth({
  axisWidth: AXIS,
  groupAmount,
  barAmountOfGroup,
  barPadding: 1,
  barGroupPadding,
  maxGroupPadding: AUTO_BAR_GROUP_PADDING_MAX.bar
})

describe('calcAutoBarWidth', () => {
  it("'auto'：類別夠寬時間距為上限 40px，與固定 40 的結果相同", () => {
    expect(bar(6, 3)).toBeCloseTo(bar(6, 3, 40))
    expect(bar(6, 3)).toBeCloseTo((146 - 40) / 3 - 1)
  })

  it("'auto'：類別多時間距與長條同步縮小（間距為類別寬度的 30%）", () => {
    const categoryWidth = AXIS / 17
    expect(bar(18, 2)).toBeCloseTo(categoryWidth * 0.7 / 2 - 1)
    expect(bar(18, 2)).toBeGreaterThan(13)
    // 固定 40px 時被壓到最小值
    expect(bar(18, 2, 40)).toBe(1)
    expect(bar(12, 4)).toBeCloseTo((AXIS / 11) * 0.7 / 4 - 1)
  })

  it("'auto'：長條很窄時 barPadding 不超過可用寬度的 20%", () => {
    const slot = (AXIS / 249) * 0.7
    expect(bar(250, 1)).toBeCloseTo(slot * 0.8)
  })

  it('最小 1px', () => {
    expect(bar(2000, 1)).toBe(1)
  })

  it('只有一個類別時以整個軸長為類別寬度', () => {
    expect(bar(1, 1)).toBeCloseTo(AXIS - 40 - 1)
  })

  it('各 Layer 的間距上限', () => {
    const stacked = calcAutoBarWidth({ axisWidth: AXIS, groupAmount: 6, barGroupPadding: 'auto', maxGroupPadding: AUTO_BAR_GROUP_PADDING_MAX.stackedBar })
    expect(stacked).toBeCloseTo(146 - 10)
  })
})

describe('resolveBarPadding', () => {
  it('barWidth 與 barGroupPadding 皆為 auto 時，間距不超過長條寬度的 1/4，與 calcAutoBarWidth 一致', () => {
    const width = bar(250, 1)
    const slot = (AXIS / 249) * 0.7
    expect(width + resolveBarPadding({ barPadding: 1, barWidthParam: 'auto', barGroupPadding: 'auto', barWidth: width })).toBeCloseTo(slot)
    expect(resolveBarPadding({ barPadding: 1, barWidthParam: 'auto', barGroupPadding: 'auto', barWidth: 20 })).toBe(1)
  })

  it('指定數字時維持原本的 barPadding', () => {
    expect(resolveBarPadding({ barPadding: 1, barWidthParam: 2, barGroupPadding: 'auto', barWidth: 2 })).toBe(1)
    expect(resolveBarPadding({ barPadding: 1, barWidthParam: 'auto', barGroupPadding: 40, barWidth: 2 })).toBe(1)
  })
})

describe('getVisibleSeriesLabels', () => {
  it('只保留有顯示中資料的 series，依原本的順序', () => {
    const visible = [[{ series: 'Growth' }], [], [{ series: 'A' }]]
    expect(getVisibleSeriesLabels(['A', 'Revenue', 'Growth'], visible)).toEqual(['A', 'Growth'])
  })

  it('全部顯示時與原本相同', () => {
    expect(getVisibleSeriesLabels(['A', 'B'], [[{ series: 'A' }], [{ series: 'B' }]])).toEqual(['A', 'B'])
  })
})

describe('groupedBarLayout', () => {
  it('uses the largest occupied group, counting zero and repeated series only once', () => {
    const row = (series: string, categoryIndex: number, value: number | null) => ({ series, categoryIndex, value })
    const data = [[row('A', 0, 0), row('A', 0, 5)], [row('B', 0, 8)], [row('C', 0, null), row('C', 1, 7)]]
    const layout = (groupLayout: 'compact' | 'fixed') => groupedBarLayout(data, ['A', 'B', 'C'],
      { groupLayout, barPadding: 0, barWidth: 'auto', barGroupPadding: 0, barRadius: false }, 120, 2, false)
    const compact = layout('compact')
    expect(compact.width).toBe(60)
    expect(compact.offset(data[0][0])).toBe(-30)
    expect(compact.offset(data[1][0])).toBe(30)
    expect(compact.offset(data[2][1])).toBe(0)
    const fixed = layout('fixed')
    expect(fixed.width).toBe(40)
    expect(fixed.offset(data[2][1])).toBe(40)
  })
})
