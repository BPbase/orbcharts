import { describe, expect, it } from 'vitest'
import { aggregate } from '../utils/aggregateUtils'

describe('aggregate', () => {
  const values = [4, null, 1, 7]

  it('sum / mean / min / max 忽略 null', () => {
    expect(aggregate(values, 'sum')).toBe(12)
    expect(aggregate(values, 'mean')).toBe(4)
    expect(aggregate(values, 'min')).toBe(1)
    expect(aggregate(values, 'max')).toBe(7)
  })

  it('median', () => {
    expect(aggregate([3, 1, 2], 'median')).toBe(2)
    expect(aggregate([4, 1, 3, 2], 'median')).toBe(2.5)
  })

  it('count 只計算非 null；none 取第一個非 null 值', () => {
    expect(aggregate(values, 'count')).toBe(3)
    expect(aggregate(values, 'none')).toBe(4)
  })

  it('全部為 null 時回傳 null', () => {
    expect(aggregate([null, null], 'sum')).toBeNull()
    expect(aggregate([], 'max')).toBeNull()
  })
})
