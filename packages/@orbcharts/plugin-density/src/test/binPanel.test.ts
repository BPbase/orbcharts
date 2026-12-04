import { describe, expect, it } from 'vitest'
import { binPanel, containsHexagon } from '../plugins/ScatterPlotWithHexbin/binPanel'

const points = [
  { x: 20, y: 20, datum: 'A' }, { x: 20, y: 20, datum: 'B' }, { x: 60, y: 64, datum: 'C' }
]

describe('六角分箱', () => {
  it('保留重合點、原始資料與總數', () => {
    expect(binPanel(points, 80, 80, 10).cells.map(cell => cell.members)).toEqual([['A', 'B'], ['C']])
  })
  it('只計入有限且在視窗內的點，包含邊界', () => {
    const rows = [0, 20, -1, 21, NaN, Infinity].map(x => ({ x, y: 10, datum: x }))
    expect(binPanel(rows, 20, 20, 4).cells.flatMap(cell => cell.members)).toEqual([0, 20])
    expect(binPanel(rows, 0, 20, 4).cells).toEqual([])
    expect(binPanel([], 20, 20, 4).cells).toEqual([])
  })
  it('半徑改變時重新聚合', () => {
    expect(binPanel(points, 80, 80, 200).cells[0].members).toEqual(['A', 'B', 'C'])
  })
  it('命中六角形邊界，排除外接矩形的四角', () => {
    expect(containsHexagon(0, -10, 10)).toBe(true)
    expect(containsHexagon(8, 4, 10)).toBe(true)
    expect(containsHexagon(8, -8, 10)).toBe(false)
    expect(containsHexagon(9, 0, 10)).toBe(false)
  })
})
