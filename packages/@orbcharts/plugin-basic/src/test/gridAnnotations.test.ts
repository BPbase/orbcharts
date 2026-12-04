import { describe, expect, it } from 'vitest'
import { isLineDashArray, resolveReferenceValue, spreadLabelCenters } from '../utils/referenceValues'

describe('參考值與端點文字', () => {
  it('保留固定值與零，以可見樣本計算統計量', () => {
    const sample = [-10, 0, 4, 18]
    expect(resolveReferenceValue(0, [])).toBe(0)
    expect(resolveReferenceValue('mean', sample)).toBe(3)
    expect(resolveReferenceValue('median', sample)).toBe(2)
    expect(resolveReferenceValue('min', sample)).toBe(-10)
    expect(resolveReferenceValue('max', sample)).toBe(18)
    expect(resolveReferenceValue('mean', [])).toBeUndefined()
  })
  it('維持系列對應並在面板兩端避讓', () => {
    expect(spreadLabelCenters([29, 0, 30, 1], 0, 30, 6)).toEqual([24, 0, 30, 6])
    expect(spreadLabelCenters([0, 1, 2], 0, 4, 10)).toEqual([0, 2, 4])
    expect(spreadLabelCenters([], 0, 40, 5)).toEqual([])
  })
  it('SVG 與 Canvas 接受相同的實線及虛線參數', () => {
    for (const d of ['none', '5, 2', '2 4 1', '.5,2']) expect(isLineDashArray(d)).toBe(true)
    for (const d of ['', '2 -3', '4px', '1,,2', '2,', 'Infinity']) expect(isLineDashArray(d)).toBe(false)
  })
})
