import { describe, expect, it } from 'vitest'
import {
  createColorInterpolator,
  createColorScale,
  parseColor,
  resolveColorScheme,
  resolveThemeColors,
  resolveTrendColor,
  resolveLocale
} from '../utils/colorScale'
import { createGridData } from '../chart/createGridData'
import { createMultivariateData } from '../chart/createMultivariateData'
import { createTreeData } from '../chart/createTreeData'
import { createGraphData } from '../chart/createGraphData'
import { createEncoding, testTheme } from './fixtures'
import type { Theme } from '../types'

describe('parseColor', () => {
  it('解析 #rgb、#rrggbb、rgb()', () => {
    expect(parseColor('#fff')).toEqual([255, 255, 255])
    expect(parseColor('#4E79A7')).toEqual([78, 121, 167])
    expect(parseColor('rgb(1, 2, 3)')).toEqual([1, 2, 3])
    expect(parseColor('not-a-color')).toBeNull()
  })
})

describe('createColorInterpolator（OKLab）', () => {
  const interpolate = createColorInterpolator(['#000000', '#ffffff'])

  it('兩端為原本的色票，超出範圍取兩端', () => {
    expect(interpolate(0)).toBe('#000000')
    expect(interpolate(1)).toBe('#ffffff')
    expect(interpolate(-1)).toBe('#000000')
    expect(interpolate(2)).toBe('#ffffff')
  })

  it('中點為 OKLab 亮度 0.5 的灰（#636363），而非 sRGB 的 #808080', () => {
    expect(interpolate(0.5)).toBe('#636363')
  })

  it('多個色票時，中間的色票位於 0.5', () => {
    const three = createColorInterpolator(['#ff0000', '#00ff00', '#0000ff'])
    expect(three(0.5)).toBe('#00ff00')
  })
})

describe('createColorScale', () => {
  it('sequential：domain 兩端對應色票兩端，null 回傳 null', () => {
    const scale = createColorScale(['#000000', '#ffffff'], [10, 20])
    expect(scale(10)).toBe('#000000')
    expect(scale(20)).toBe('#ffffff')
    expect(scale(30)).toBe('#ffffff')
    expect(scale(null)).toBeNull()
  })

  it('diverging：midpoint 對應中間色票', () => {
    const scale = createColorScale(['#ff0000', '#ffffff', '#0000ff'], [-10, 30], { scale: 'diverging', midpoint: 0 })
    expect(scale(0)).toBe('#ffffff')
    expect(scale(-10)).toBe('#ff0000')
    expect(scale(30)).toBe('#0000ff')
  })
})

describe('resolveColorScheme', () => {
  it("沒有 window（測試環境）時 'auto' 視為 light", () => {
    expect(resolveColorScheme('auto')).toBe('light')
    expect(resolveColorScheme('dark')).toBe('dark')
  })
})

describe('resolveThemeColors', () => {
  it('未設定 positive / negative 時依 trendColor 取預設值', () => {
    const greenUp = resolveThemeColors({ ...testTheme, trendColor: 'greenUp' })
    const redUp = resolveThemeColors({ ...testTheme, trendColor: 'redUp' })
    expect(greenUp.positive).toBe(redUp.negative)
    expect(greenUp.negative).toBe(redUp.positive)
    // 'auto' 在語系設定完成前視為 greenUp
    expect(resolveThemeColors({ ...testTheme, trendColor: 'auto' }).positive).toBe(greenUp.positive)
  })

  it('有設定的色票優先', () => {
    const theme: Theme = {
      ...testTheme,
      colors: { ...testTheme.colors, light: { ...testTheme.colors.light, positive: '#123456', sequential: ['#000000', '#ffffff'] } }
    }
    const colors = resolveThemeColors(theme)
    expect(colors.positive).toBe('#123456')
    expect(colors.sequential).toEqual(['#000000', '#ffffff'])
    expect(colors.diverging.length).toBeGreaterThanOrEqual(2)
  })
})

describe("encoding.color.by: 'value'", () => {
  const blackWhite: Theme = {
    ...testTheme,
    colors: { ...testTheme.colors, light: { ...testTheme.colors.light, sequential: ['#000000', '#ffffff'], diverging: ['#ff0000', '#ffffff', '#0000ff'] } }
  }
  const valueEncoding = createEncoding({ color: { by: 'value', scale: 'sequential', domain: 'auto', midpoint: 0, dimension: 'auto' } })

  it('grid：依各 dataset 的最小值與最大值上色，null 使用 secondary', () => {
    const rawData = [
      { series: 'A', category: 'c1', value: 0 },
      { series: 'A', category: 'c2', value: 10 },
      { series: 'B', category: 'c1', value: 5 },
      { series: 'B', category: 'c2', value: null }
    ]
    const [dataset] = createGridData(rawData, valueEncoding, blackWhite)
    expect(dataset[0].map(d => d.color)).toEqual(['#000000', '#ffffff'])
    expect(dataset[1][1].color).toBe(blackWhite.colors.light.secondary)
  })

  it('指定 domain 時超出範圍取兩端顏色', () => {
    const encoding = createEncoding({ color: { by: 'value', scale: 'sequential', domain: [0, 5], midpoint: 0, dimension: 'auto' } })
    const [dataset] = createGridData([{ series: 'A', category: 'c1', value: 100 }], encoding, blackWhite)
    expect(dataset[0][0].color).toBe('#ffffff')
  })

  it('diverging + auto：以 midpoint 為中心取對稱範圍', () => {
    const encoding = createEncoding({ color: { by: 'value', scale: 'diverging', domain: 'auto', midpoint: 0, dimension: 'auto' } })
    const rawData = [
      { series: 'A', category: 'c1', value: -5 },
      { series: 'A', category: 'c2', value: 0 },
      { series: 'A', category: 'c3', value: 20 }
    ]
    const [dataset] = createGridData(rawData, encoding, blackWhite)
    // 範圍為 -20 ~ 20：0 為中間色、20 為最後一個色票
    expect(dataset[0][1].color).toBe('#ffffff')
    expect(dataset[0][2].color).toBe('#0000ff')
  })

  it('multivariate：預設以最後一個維度上色，也可用名稱指定', () => {
    const rawData = [
      { series: 'A', x: 1, y: 100, z: 0 },
      { series: 'A', x: 2, y: 0, z: 10 }
    ]
    const byLast = createMultivariateData(rawData, valueEncoding, blackWhite)[0][0]
    expect(byLast.map(d => d.color)).toEqual(['#000000', '#ffffff'])
    const byY = createMultivariateData(rawData, createEncoding({ color: { by: 'value', dimension: 'y' } }), blackWhite)[0][0]
    expect(byY.map(d => d.color)).toEqual(['#ffffff', '#000000'])
  })

  it('tree：以葉節點計算數值範圍', () => {
    const rawData = [
      { id: 'root', name: 'root', value: 1000 },
      { id: 'a', name: 'a', parent: 'root', value: 0 },
      { id: 'b', name: 'b', parent: 'root', value: 10 }
    ]
    const [root] = createTreeData(rawData, valueEncoding, blackWhite)
    const colorOf = (id: string) => root.children.find(child => child.id === id)!.color
    expect(colorOf('a')).toBe('#000000')
    expect(colorOf('b')).toBe('#ffffff')
  })

  it('graph：節點與連線各自計算數值範圍', () => {
    const rawData = [
      { id: 'n1', name: 'n1', value: 0 },
      { id: 'n2', name: 'n2', value: 100 },
      { id: 'e1', source: 'n1', target: 'n2', value: 1 }
    ]
    const [graph] = createGraphData(rawData, valueEncoding, blackWhite)
    expect(graph.nodes.map(d => d.color)).toEqual(['#000000', '#ffffff'])
    // 只有一條連線時範圍為 [1, 1]，取中間色
    expect(graph.edges[0].color).not.toBe(blackWhite.colors.light.secondary)
  })

  it('分類上色時不受影響', () => {
    const [dataset] = createGridData([{ series: 'A', category: 'c1', value: 3 }], createEncoding(), blackWhite)
    expect(dataset[0][0].color).toBe(blackWhite.colors.light.data[0])
  })
})

describe('語系', () => {
  it("resolveLocale：'auto' 在沒有 navigator 語系時為 en-US；無效的語系標籤視為 en-US", () => {
    expect(resolveLocale('zh-tw')).toBe('zh-TW')
    expect(resolveLocale('not a locale!')).toBe('en-US')
  })

  it("resolveTrendColor：'auto' 依語系判斷（台灣、中國為紅漲綠跌）", () => {
    expect(resolveTrendColor('auto', 'zh-TW')).toBe('redUp')
    expect(resolveTrendColor('auto', 'zh-CN')).toBe('redUp')
    expect(resolveTrendColor('auto', 'en-US')).toBe('greenUp')
    expect(resolveTrendColor('greenUp', 'zh-TW')).toBe('greenUp')
  })
})
