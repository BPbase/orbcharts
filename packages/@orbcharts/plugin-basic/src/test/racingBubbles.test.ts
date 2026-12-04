import { describe, expect, it } from 'vitest'
import { calcRacingBubbleRadiusScale, calcFrameBubbles, RACING_BUBBLE_AREA_RATIO } from '../plugins/RacingPlot/racingBubbles'

type D = { series: string, value: number | null, visible?: boolean }

// [series][frame]
const data: D[][] = [
  [{ series: 'A', value: 10 }, { series: 'A', value: 40 }, { series: 'A', value: 80 }],
  [{ series: 'B', value: 20 }, { series: 'B', value: 30 }, { series: 'B', value: null }],
  [{ series: 'C', value: 0 }, { series: 'C', value: 30 }, { series: 'C', value: 20, visible: false }]
]

describe('calcRacingBubbleRadiusScale', () => {
  it('面積與數值成正比', () => {
    const r = calcRacingBubbleRadiusScale(data, 100)
    expect((r(40) / r(10)) ** 2).toBeCloseTo(4)
  })

  it('加總最大的那一幀（第 2 幀：40 + 30 + 30）面積總和為內切圓的固定比例', () => {
    const r = calcRacingBubbleRadiusScale(data, 100)
    const area = [40, 30, 30].reduce((s, v) => s + r(v) ** 2, 0)
    expect(area / (100 * 100)).toBeCloseTo(RACING_BUBBLE_AREA_RATIO)
  })

  it('其他幀的泡泡較小（逐幀變大）', () => {
    const r = calcRacingBubbleRadiusScale(data, 100)
    const frame0 = [10, 20].reduce((s, v) => s + r(v) ** 2, 0)
    expect(frame0 / (100 * 100)).toBeLessThan(RACING_BUBBLE_AREA_RATIO)
  })

  it('無值、0 與負值的半徑為 0；沒有資料時不出錯', () => {
    const r = calcRacingBubbleRadiusScale(data, 100)
    expect(r(null)).toBe(0)
    expect(r(0)).toBe(0)
    expect(r(-5)).toBe(0)
    expect(calcRacingBubbleRadiusScale([], 100)(10)).toBe(0)
  })
})

describe('calcFrameBubbles', () => {
  it('每個 series 一個泡泡，以 series 名稱為 id；隱藏、無值與 0 不顯示', () => {
    expect(calcFrameBubbles(data, 0).map(b => b.id)).toEqual(['A', 'B'])
    expect(calcFrameBubbles(data, 1).map(b => b.id)).toEqual(['A', 'B', 'C'])
    expect(calcFrameBubbles(data, 2).map(b => b.id)).toEqual(['A'])
    expect(calcFrameBubbles(data, 1)[2].datum.value).toBe(30)
  })

  it('超出範圍的幀沒有泡泡', () => {
    expect(calcFrameBubbles(data, 5)).toEqual([])
  })
})
