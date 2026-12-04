import { describe, expect, it } from 'vitest'
import { createGridData } from '../chart/createGridData'
import { createEncoding, testTheme } from './fixtures'

describe('createGridData', () => {
  const rawData = [
    { series: 'A', category: 'c1', value: 1 },
    { series: 'A', category: 'c2', value: 2 },
    { series: 'B', category: 'c2', value: 20 },
    { series: 'B', category: 'c3', value: 30 }
  ]

  it('依 series 分組，所有 series 共用同一個類別順序', () => {
    const [dataset] = createGridData(rawData, createEncoding(), testTheme)
    expect(dataset.map(series => series[0].series)).toEqual(['A', 'B'])
    for (const series of dataset) {
      expect(series.map(d => d.category)).toEqual(['c1', 'c2', 'c3'])
      expect(series.map(d => d.categoryIndex)).toEqual([0, 1, 2])
    }
  })

  it('缺少的類別以 value 為 null 的資料補上', () => {
    const [dataset] = createGridData(rawData, createEncoding(), testTheme)
    expect(dataset[0].map(d => d.value)).toEqual([1, 2, null])
    expect(dataset[1].map(d => d.value)).toEqual([null, 20, 30])
  })

  it('category.sort 指定順序', () => {
    const encoding = createEncoding({ category: { from: 'category', sort: ['c3', 'c1', 'c2'] } })
    const [dataset] = createGridData(rawData, encoding, testTheme)
    expect(dataset[0].map(d => d.category)).toEqual(['c3', 'c1', 'c2'])
  })

  it('value.aggregate 彙總同類別的多筆資料', () => {
    const data = [
      { series: 'A', category: 'c1', value: 1 },
      { series: 'A', category: 'c1', value: 4 }
    ]
    const encoding = createEncoding({ value: { from: 'value', sort: 'original', aggregate: 'sum' } })
    const [dataset] = createGridData(data, encoding, testTheme)
    expect(dataset[0]).toHaveLength(1)
    expect(dataset[0][0].value).toBe(5)
  })

  it('二維陣列為多個 dataset', () => {
    const result = createGridData([rawData, rawData.slice(0, 2)], createEncoding(), testTheme)
    expect(result).toHaveLength(2)
    expect(result[1]).toHaveLength(1)
  })

  it('color.by: series 依 series 索引取色', () => {
    const [dataset] = createGridData(rawData, createEncoding({ color: { by: 'series' } }), testTheme)
    expect(dataset[0][0].color).toBe(testTheme.colors.light.data[0])
    expect(dataset[1][0].color).toBe(testTheme.colors.light.data[1])
  })

  it('非數值的 value 視為 null', () => {
    const [dataset] = createGridData([{ series: 'A', category: 'c1', value: 'x' as any }], createEncoding(), testTheme)
    expect(dataset[0][0].value).toBeNull()
  })
})
