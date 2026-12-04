import { describe, expect, it } from 'vitest'
import { calcOrbitLayout, valueToRadius, ORBIT_BUBBLE_AREA_RATIO } from '../plugins/OrbitPlot/orbitLayout'

const d = (id: string, series: string, value: number | null, visible = true) => ({ id, series, value, visible })
const box = { left: 10, top: 20, width: 400, height: 300 }

describe('calcOrbitLayout', () => {
  const data = [d('a1', 'A', 40), d('a2', 'A', 10), d('b1', 'B', 30), d('c1', 'C', 20)]

  it('圓心為繪圖區中心，內切圓半徑為短邊的一半', () => {
    const layout = calcOrbitLayout({ data, seriesLabels: ['A', 'B', 'C'], radiusBy: 'series', ...box })
    expect(layout.cx).toBe(210)
    expect(layout.cy).toBe(170)
    expect(layout.outerRadius).toBe(150)
  })

  it('泡泡面積與數值成正比', () => {
    for (const radiusBy of ['series', 'value'] as const) {
      const r = calcOrbitLayout({ data, seriesLabels: ['A', 'B', 'C'], radiusBy, ...box }).bubbleRadius
      expect((r.get('a1')! / r.get('a2')!) ** 2).toBeCloseTo(4)
    }
  })

  it("'value'：泡泡面積總和為內切圓的固定比例", () => {
    const r = calcOrbitLayout({ data, seriesLabels: ['A', 'B', 'C'], radiusBy: 'value', ...box }).bubbleRadius
    const area = Array.from(r.values()).reduce((s, x) => s + x * x, 0)
    expect(area / (150 * 150)).toBeCloseTo(ORBIT_BUBBLE_AREA_RATIO)
  })

  it("'series'：每個 series 一個軌道，第一個在最內圈，最外圈泡泡的外緣在內切圓上", () => {
    const layout = calcOrbitLayout({ data, seriesLabels: ['A', 'B', 'C'], radiusBy: 'series', ...box })
    expect(layout.seriesOrbits.map(o => o.series)).toEqual(['A', 'B', 'C'])
    const [a, b, c] = layout.seriesOrbits.map(o => o.radius)
    expect(a).toBeLessThan(b)
    expect(b).toBeLessThan(c)
    expect(c).toBeCloseTo(layout.orbitRadius)
    expect(layout.targetRadius.get('a1')).toBe(a)
    expect(layout.targetRadius.get('c1')).toBe(c)
    expect(c + layout.bubbleRadius.get('c1')!).toBeCloseTo(layout.outerRadius)
  })

  it("'series'：每圈的周長放得下該圈的泡泡，相鄰兩圈的泡泡不重疊", () => {
    const many = [
      d('a1', 'A', 50), d('a2', 'A', 40), d('a3', 'A', 30),
      ...Array.from({ length: 8 }, (_, i) => d(`b${i}`, 'B', 10 + i)),
      d('c1', 'C', 5)
    ]
    const layout = calcOrbitLayout({ data: many, seriesLabels: ['A', 'B', 'C'], radiusBy: 'series', ...box })
    const radiiOf = (series: string) => many.filter(x => x.series === series).map(x => layout.bubbleRadius.get(x.id)!)
    layout.seriesOrbits.forEach(orbit => {
      const diameters = radiiOf(orbit.series!).reduce((s, r) => s + 2 * r, 0)
      expect(2 * Math.PI * orbit.radius).toBeGreaterThanOrEqual(diameters)
    })
    for (let i = 1; i < layout.seriesOrbits.length; i++) {
      const inner = layout.seriesOrbits[i - 1]
      const outer = layout.seriesOrbits[i]
      const gap = outer.radius - inner.radius
      expect(gap).toBeGreaterThanOrEqual(Math.max(...radiiOf(inner.series!)) + Math.max(...radiiOf(outer.series!)))
    }
  })

  it("'series'：沒有顯示中資料的 series 不建立軌道", () => {
    const layout = calcOrbitLayout({ data: [d('a', 'A', 5), d('b', 'B', 5, false), d('c', 'C', null)], seriesLabels: ['A', 'B', 'C'], radiusBy: 'series', ...box })
    expect(layout.seriesOrbits.map(o => o.series)).toEqual(['A'])
    expect(layout.bubbleRadius.has('b')).toBe(false)
    expect(layout.bubbleRadius.has('c')).toBe(false)
  })

  it("'value'：數值越大越靠近中心", () => {
    const layout = calcOrbitLayout({ data, seriesLabels: ['A', 'B', 'C'], radiusBy: 'value', ...box })
    expect(layout.valueDomain).toEqual([10, 40])
    expect(layout.targetRadius.get('a1')).toBe(0)
    expect(layout.targetRadius.get('a2')).toBeCloseTo(layout.orbitRadius)
    expect(layout.targetRadius.get('b1')!).toBeLessThan(layout.targetRadius.get('c1')!)
    expect(layout.seriesOrbits).toEqual([])
  })

  it('沒有資料時不出錯', () => {
    const layout = calcOrbitLayout({ data: [], seriesLabels: [], radiusBy: 'value', ...box })
    expect(layout.bubbleRadius.size).toBe(0)
    expect(layout.valueDomain).toBeNull()
  })
})

describe('valueToRadius', () => {
  it('最大值在中心、最小值在最外圈，超出範圍時限制在兩端', () => {
    expect(valueToRadius(40, [10, 40], 100)).toBe(0)
    expect(valueToRadius(10, [10, 40], 100)).toBe(100)
    expect(valueToRadius(25, [10, 40], 100)).toBe(50)
    expect(valueToRadius(50, [10, 40], 100)).toBe(0)
  })
  it('只有一個值時放在一半的位置', () => {
    expect(valueToRadius(5, [5, 5], 100)).toBe(50)
  })
})
