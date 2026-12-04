import { describe, expect, it } from 'vitest'
import { resolveDimensionIndexes, getDimensionValues, isDimensionsParam } from '../utils/dimensions'

const names = ['open', 'high', 'low', 'close']
const datum = { multivariate: names.map((name, index) => ({ index, name, value: (index + 1) * 10 })) }

describe('resolveDimensionIndexes', () => {
  it("'auto' 依維度順序", () => {
    expect(resolveDimensionIndexes('auto', names, 2)).toEqual([0, 1])
    expect(resolveDimensionIndexes('auto', ['x'], 2)).toEqual([0, -1])
  })

  it('依 name 或索引，找不到的為 -1', () => {
    expect(resolveDimensionIndexes(['low', 'high'], names, 2)).toEqual([2, 1])
    expect(resolveDimensionIndexes([3, 'none'], names, 2)).toEqual([3, -1])
    expect(resolveDimensionIndexes([9, 0], names, 2)).toEqual([-1, 0])
  })
})

describe('getDimensionValues', () => {
  it('依索引取值，找不到的維度為 null', () => {
    expect(getDimensionValues(datum, [2, 1, -1])).toEqual([30, 20, null])
  })
})

describe('isDimensionsParam', () => {
  it('驗證參數', () => {
    expect(isDimensionsParam('auto', 2)).toBe(true)
    expect(isDimensionsParam(['low', 3], 2)).toBe(true)
    expect(isDimensionsParam(['low'], 2)).toBe(false)
    expect(isDimensionsParam([1.5, 2], 2)).toBe(false)
    expect(isDimensionsParam(null, 2)).toBe(false)
  })
})
