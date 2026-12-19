import { describe, expect, it } from 'vitest'
import { createBinKeys } from '../plugins/ScatterPlotWithHexbin/binKeys'
import type { Colors, ModelDatumMultivariate, Theme } from '@orbcharts/core'
import { buildHexPanels } from '../plugins/ScatterPlotWithHexbin/scene'

const colors: Colors = {
  sequential: ['#fff', '#00f'],
  diverging: ['#f00', '#fff', '#00f'],
  trendColors: { red: 'red', green: 'green' },
  data: ['#00f'], primary: '#000', secondary: '#888', dataContrast: ['#fff'], background: '#fff'
}
const theme: Theme = { colorScheme: 'light', colors: { light: colors, dark: { ...colors, sequential: ['#135', '#def'] } }, fontSize: 12 }

function point (value: number, series: string) {
  const datum: ModelDatumMultivariate = {
    id: String(value), modelType: 'multivariate', index: 0, name: 'sample',
    value, data: {}, color: '#000', series, seriesIndex: 0,
    category: '', categoryIndex: 0, multivariate: []
  }
  return { x: value, y: value, datum }
}

const panel = {
  left: 10, top: 20, width: 50, height: 50,
  xScale: (n: number) => n * 2, yScale: (n: number) => 50 - n * 2
}

describe('六角箱面板與事件資料', () => {
  it('先投影並裁切；不同面板各自分箱，相同筆數使用相同顏色', () => {
    const a = point(10, 'A')
    const b = point(10, 'B')
    const inputs = [
      { ...panel, points: [a, b, point(50, 'B')] },
      { ...panel, left: 70, points: [a, a, point(20, 'A')] }
    ]
    const [first, second] = buildHexPanels(inputs, 8, theme, 'zh-TW', 'auto')
    expect(first.cells).toHaveLength(1)
    expect(second.cells).toHaveLength(2)
    expect(first.cells[0].target).toMatchObject({
      series: '', value: 2, data: { count: 2, members: [a.datum, b.datum] },
      multivariate: [{ index: 0, name: '筆數', value: 2 }]
    })
    expect(first.cells[0].target.color).toBe(second.cells[0].target.color)
    expect(first.cells[0].target.color).not.toBe(second.cells[1].target.color)
    expect(second.cells[0].target.series).toBe('A')
  })

  it('同座標同名稱跨類別獨立分箱，命中保留面板類別', () => {
    const inputs = ['North', 'South'].map((category, categoryIndex) => ({
      ...panel, points: ['Online', 'Retail'].map(series => {
        const p = point(10, series)
        return { ...p, datum: { ...p.datum, id: category + series, category, categoryIndex, panelBy: 'category' as const } }
      })
    }))
    const [a, b] = buildHexPanels(inputs, 8, theme, 'zh-TW', 'auto').map(p => p.cells[0].target)
    expect(a).toMatchObject({ category: 'North', categoryIndex: 0, series: '', value: 2 })
    expect(b).toMatchObject({ category: 'South', categoryIndex: 1, series: '', value: 2, color: a.color })
    expect(a.id).not.toBe(b.id)
  })

  it.each([
    ['zh-Hans', 'auto', '筆數'],
    ['fr-FR', 'auto', 'Count'],
    ['und', 'auto', 'Count'],
    ['zh-TW', '觀測數', '觀測數'],
    ['en-US', '觀測數', '觀測數']
  ])('語系 %s 與設定 %s 顯示 %s', (locale, label, expected) => {
    const [panelResult] = buildHexPanels([{ ...panel, points: [point(3, 'A')] }], 10, theme, locale, label)
    expect(panelResult.cells[0].target.multivariate[0].name).toBe(expected)
  })

  it('切換佈景採用對應色階，更新時空面板會清空', () => {
    const input = { ...panel, points: [point(3, 'A')] }
    const light = buildHexPanels([input], 10, theme, 'en-US', 'auto')
    const dark = buildHexPanels([input], 10, { ...theme, colorScheme: 'dark' }, 'en-US', 'auto')
    expect(light[0].cells[0].target.color).not.toBe(dark[0].cells[0].target.color)
    expect(light[0].cells[0].target.multivariate[0].name).toBe('Count')
    expect(buildHexPanels([{ ...panel, points: [] }], 10, theme, 'en-US', 'auto')[0].cells).toEqual([])
  })
})

describe('re-binned mark identity', () => {
  it('follows members to new slots, with one successor per old bin on split and merge', () => {
    const track = createBinKeys()
    const build = (xs: number[]) => buildHexPanels([{ ...panel, points: xs.map((x, i) => ({
      ...point(i, 'A'), x, y: 10
    })) }], 4, theme, 'en', 'auto')
    const initial = build([5, 5, 5])
    const old = track(initial).get(initial[0].cells[0])
    const split = build([5, 15, 15])
    const keys = track(split)
    expect(keys.get(split[0].cells[1])).toBe(old)
    expect(keys.get(split[0].cells[0])).not.toBe(old)
    const merged = build([20, 20, 20])
    expect(track(merged).get(merged[0].cells[0])).toBe(old)
    track([])
    const restored = build([20, 20, 20])
    expect(track(restored).get(restored[0].cells[0])).not.toBe(old)
  })
})
