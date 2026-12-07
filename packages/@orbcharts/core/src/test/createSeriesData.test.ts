import { describe, expect, it } from 'vitest'
import { createSeriesData } from '../chart/createSeriesData'
import { createEncoding, testTheme } from './fixtures'

describe('createSeriesData', () => {
  const rawData = [
    { series: 'A', category: 'c1', value: 3, name: 'a1' },
    { series: 'B', category: 'c2', value: 5, name: 'b1' },
    { series: 'A', category: 'c2', value: 4, name: 'a2' }
  ]

  it('依 series 分組並保留 name 與 value', () => {
    const [dataset] = createSeriesData(rawData, createEncoding(), testTheme)
    expect(dataset.map(series => series.map(d => d.name))).toEqual([['a1', 'a2'], ['b1']])
    expect(dataset[0].map(d => d.value)).toEqual([3, 4])
  })

  it('相同類別在不同 series 中有相同的 categoryIndex', () => {
    const [dataset] = createSeriesData(rawData, createEncoding(), testTheme)
    const indexOf = (category: string) => dataset.flat().filter(d => d.category === category).map(d => d.categoryIndex)
    expect(new Set(indexOf('c2')).size).toBe(1)
  })
})
