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
})
