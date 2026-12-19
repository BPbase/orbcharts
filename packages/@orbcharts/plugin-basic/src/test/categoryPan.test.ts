import { describe, expect, it } from 'vitest'
import { panCategoryDomain } from '../utils/categoryPan'

describe('panCategoryDomain', () => {
  it('accumulates fractional movement without resizing the window', () => {
    let state = { domain: [2, 4] as [number, number], remainder: 0 }
    for (const first of [2, 3, 3, 3, 3, 4, 4, 4]) {
      state = panCategoryDomain(state.domain, 9, state.remainder + 0.25)
      expect(state.domain).toEqual([first, first + 2])
    }
  })

  it('clamps the whole window and discards overscroll in both directions', () => {
    const right = panCategoryDomain([2, 4], 9, 20)
    expect(right).toEqual({ domain: [7, 9], remainder: 0 })
    expect(panCategoryDomain(right.domain, 9, -0.6).domain).toEqual([6, 8])
    const left = panCategoryDomain([6, 8], 9, -20)
    expect(left).toEqual({ domain: [0, 2], remainder: 0 })
    expect(panCategoryDomain(left.domain, 9, 0.6).domain).toEqual([1, 3])
  })

  it('keeps a full domain stationary and handles a shrinking dataset', () => {
    expect(panCategoryDomain([0, 5], 5, 1).domain).toEqual([0, 5])
    expect(panCategoryDomain([4, 8], 2, -1).domain).toEqual([0, 2])
    expect(panCategoryDomain([0, 0], 0, 1).domain).toEqual([0, 0])
    expect(panCategoryDomain([0, -1], -1, -1).domain).toEqual([0, 0])
  })
})
