import { describe, it, expect } from 'vitest'
import type { ComputedDatumSeries, Layout } from '../plugins/SetPlot/types'
import { DEFAULT_SET_PLOT_VENN_PARAMS } from '../plugins/SetPlot/defaults'
import {
  buildVennAreas,
  computeVennLayout,
  hitTestVennCircle,
  parseSetNames
} from '../plugins/SetPlot/vennLayout'

function makeSeriesDatum (id: string, series: string, value: number, seriesIndex: number): ComputedDatumSeries {
  return {
    id,
    index: seriesIndex,
    name: series,
    series,
    seriesIndex,
    value,
    color: seriesIndex === 0 ? '#4e79a7' : seriesIndex === 1 ? '#f28e2b' : '#e15759',
    modelType: 'series',
    visible: true
  } as ComputedDatumSeries
}

const layout: Layout = {
  width: 600,
  height: 400,
  left: 24,
  top: 24,
  right: 24,
  bottom: 24,
  rootWidth: 648,
  rootHeight: 448
}

describe('vennLayout', () => {
  it('parses single and combined set names using custom separator and trims whitespace', () => {
    expect(parseSetNames('Web', '&')).toEqual(['Web'])
    expect(parseSetNames('Web & Mobile & Desktop', '&')).toEqual(['Web', 'Mobile', 'Desktop'])
    expect(parseSetNames('A | B | A', '|')).toEqual(['A', 'B'])
  })

  it('builds deduplicated Venn areas and auto-infers missing base sets', () => {
    const datums = [
      makeSeriesDatum('1', 'Web', 100, 0),
      makeSeriesDatum('2', 'Web & Mobile', 30, 1),
      makeSeriesDatum('3', 'Mobile & Web', 10, 2)
    ]

    const { areas } = buildVennAreas(datums, '&')
    const web = areas.find(a => a.sets.length === 1 && a.sets[0] === 'Web')!
    const mobile = areas.find(a => a.sets.length === 1 && a.sets[0] === 'Mobile')!
    const overlap = areas.find(a => a.sets.length === 2)!

    expect(web.size).toBe(100)
    // Mobile 雖未單獨列出，應自動補齊至少等於合併後的交集值 40
    expect(mobile.size).toBe(40)
    // 'Web & Mobile' 與 'Mobile & Web' 應合併為同一交集
    expect(overlap.size).toBe(40)
  })

  it('computes 3-set proportional Venn circles, intersection paths, and hit-testing', () => {
    const datums = [
      makeSeriesDatum('w', 'Web', 120, 0),
      makeSeriesDatum('m', 'Mobile', 95, 1),
      makeSeriesDatum('d', 'Desktop', 70, 2),
      makeSeriesDatum('wm', 'Web & Mobile', 42, 3),
      makeSeriesDatum('wd', 'Web & Desktop', 28, 4),
      makeSeriesDatum('md', 'Mobile & Desktop', 18, 5),
      makeSeriesDatum('wmd', 'Web & Mobile & Desktop', 12, 6)
    ]

    const result = computeVennLayout({
      layout,
      visibleComputedData: datums,
      layerParams: DEFAULT_SET_PLOT_VENN_PARAMS
    })

    expect(result.circles).toHaveLength(3)
    expect(result.intersections).toHaveLength(4)

    // 面積最大者半徑最大：Web > Mobile > Desktop
    const cWeb = result.circles.find(c => c.setName === 'Web')!
    const cMob = result.circles.find(c => c.setName === 'Mobile')!
    const cDesk = result.circles.find(c => c.setName === 'Desktop')!
    expect(cWeb.r).toBeGreaterThan(cMob.r)
    expect(cMob.r).toBeGreaterThan(cDesk.r)

    // 所有圓皆位於繪圖區範圍內
    for (const c of result.circles) {
      expect(c.cx - c.r).toBeGreaterThanOrEqual(0)
      expect(c.cx + c.r).toBeLessThanOrEqual(layout.width + 0.5)
      expect(c.cy - c.r).toBeGreaterThanOrEqual(0)
      expect(c.cy + c.r).toBeLessThanOrEqual(layout.height + 0.5)
    }

    // 交集依階數由小到大排序（3-way 在最後、繪製最上層）且皆有合法 SVG path
    expect(result.intersections[result.intersections.length - 1].sets).toHaveLength(3)
    for (const inter of result.intersections) {
      expect(inter.path.startsWith('M')).toBe(true)
    }

    // 命中圓心必命中對應集合
    expect(hitTestVennCircle(result.circles, cWeb.cx, cWeb.cy)).not.toBeNull()
    expect(hitTestVennCircle(result.circles, -50, -50)).toBeNull()
  })
})
