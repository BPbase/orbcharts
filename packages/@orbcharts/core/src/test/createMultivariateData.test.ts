import { describe, expect, it } from 'vitest'
import { createMultivariateData } from '../chart/createMultivariateData'
import { createEncoding, testTheme } from './fixtures'

describe('createMultivariateData', () => {
  it('依 encoding.multivariate 取出各維度的數值，非數值為 null', () => {
    const rawData = [{ series: 'A', x: 1, y: 2, z: 'n/a' }]
    const [dataset] = createMultivariateData(rawData as any, createEncoding(), testTheme)
    const datum = dataset[0][0]
    expect(datum.multivariate.map(d => [d.name, d.value])).toEqual([['x', 1], ['y', 2], ['z', null]])
    expect(datum.value).toBeNull()
  })

  it('不彙總：同類別的多筆資料各自保留', () => {
    const rawData = [
      { series: 'A', category: 'c1', x: 1, y: 1 },
      { series: 'A', category: 'c1', x: 2, y: 2 }
    ]
    const [dataset] = createMultivariateData(rawData, createEncoding(), testTheme)
    expect(dataset[0]).toHaveLength(2)
  })

  it('自訂維度名稱與欄位', () => {
    const rawData = [{ series: 'S', category: '2026-12-01', open: 10, high: 12, low: 9, close: 11 }]
    const encoding = createEncoding({
      multivariate: [
        { from: 'open', name: 'open' },
        { from: 'high', name: 'high' },
        { from: 'low', name: 'low' },
        { from: 'close', name: 'close' }
      ]
    })
    const [dataset] = createMultivariateData(rawData as any, encoding, testTheme)
    expect(dataset[0][0].multivariate.map(d => d.value)).toEqual([10, 12, 9, 11])
    expect(dataset[0][0].category).toBe('2026-12-01')
  })

  describe('跨 series 的類別對齊', () => {
    // 兩檔股票的交易日不完全相同
    const rawData = [
      { series: 'A', category: 'd1', x: 1 },
      { series: 'A', category: 'd3', x: 3 },
      { series: 'B', category: 'd2', x: 20 },
      { series: 'B', category: 'd3', x: 30 }
    ]

    it('相同類別在不同 series 中有相同的 categoryIndex', () => {
      const [dataset] = createMultivariateData(rawData, createEncoding(), testTheme)
      const indexOf = (series: number, category: string) => dataset[series].find(d => d.category === category)!.categoryIndex
      expect(indexOf(0, 'd3')).toBe(indexOf(1, 'd3'))
      // 全域順序依原始資料出現的順序：d1、d3、d2
      expect(dataset[0].map(d => [d.category, d.categoryIndex])).toEqual([['d1', 0], ['d3', 1]])
      expect(dataset[1].map(d => [d.category, d.categoryIndex])).toEqual([['d3', 1], ['d2', 2]])
    })

    it('該 series 沒有的類別不補空資料', () => {
      const [dataset] = createMultivariateData(rawData, createEncoding(), testTheme)
      expect(dataset.map(series => series.length)).toEqual([2, 2])
    })

    it('category.sort 為 alphabetical 或指定順序時，各 series 依同一個順序', () => {
      const alphabetical = createMultivariateData(rawData, createEncoding({ category: { from: 'category', sort: 'alphabetical' } }), testTheme)[0]
      expect(alphabetical[1].map(d => [d.category, d.categoryIndex])).toEqual([['d2', 1], ['d3', 2]])
      const specified = createMultivariateData(rawData, createEncoding({ category: { from: 'category', sort: ['d3', 'd2', 'd1'] } }), testTheme)[0]
      expect(specified[0].map(d => [d.category, d.categoryIndex])).toEqual([['d3', 0], ['d1', 2]])
    })

    it('color.by: category 時，相同類別在不同 series 中顏色相同', () => {
      const [dataset] = createMultivariateData(rawData, createEncoding({ color: { by: 'category' } }), testTheme)
      const colorOf = (series: number) => dataset[series].find(d => d.category === 'd3')!.color
      expect(colorOf(0)).toBe(colorOf(1))
    })
  })
})
