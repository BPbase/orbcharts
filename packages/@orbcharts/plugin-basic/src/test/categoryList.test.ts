import { describe, expect, it } from 'vitest'
import { createCategoryList, createCategoryAxisData } from '../utils/categoryList'

const datum = (category: string, categoryIndex: number, categoryTime: number | null = null) => ({ category, categoryIndex, categoryTime })

describe('createCategoryList', () => {
  it('依 categoryIndex 整理所有 series 的類別（第一個 series 缺少類別時不會錯位）', () => {
    // series 模型不補空資料：A 沒有 c1，B 沒有 c3
    const data = [
      [datum('c2', 1), datum('c3', 2)],
      [datum('c1', 0), datum('c2', 1)]
    ]
    expect(createCategoryList(data).map(d => d.label)).toEqual(['c1', 'c2', 'c3'])
  })

  it('保留時間類別的時間', () => {
    const list = createCategoryList([[datum('2026-01-01', 0, 1), datum('2026-01-02', 1, 2)]])
    expect(list.map(d => d.time)).toEqual([1, 2])
    expect(createCategoryAxisData(list)[0].map(d => [d.category, d.categoryIndex, d.categoryTime])).toEqual([
      ['2026-01-01', 0, 1],
      ['2026-01-02', 1, 2]
    ])
  })

  it('沒有資料時為空陣列', () => {
    expect(createCategoryList([])).toEqual([])
  })
})
