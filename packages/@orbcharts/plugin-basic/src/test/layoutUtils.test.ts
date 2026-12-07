import { describe, expect, it } from 'vitest'
import { calcContainerPositionScaled } from '../utils/orbchartsUtils'
import { getTickTextTransform, parseTickFormatValue } from '../utils/d3Utils'

const layout = { width: 400, height: 300, top: 10, right: 20, bottom: 30, left: 40, rootWidth: 460, rootHeight: 340 }

describe('calcContainerPositionScaled', () => {
  it('2 × 2 container：位置與縮放比例', () => {
    const container = { columns: 2, rows: 2, columnGap: 20, rowGap: 10 }
    const positions = calcContainerPositionScaled(layout as any, container, 4)
    expect(positions.map(p => [p.columnIndex, p.rowIndex])).toEqual([[0, 0], [1, 0], [0, 1], [1, 1]])
    // 寬 (400 - 20) / 2 = 190、高 (300 - 10) / 2 = 145
    expect(positions[3].translate).toEqual([190 + 20, 145 + 10])
    expect(positions[0].scale).toEqual([190 / 400, 145 / 300])
  })

  it("gap 為 'auto' 時使用 layout 的左右、上下留白", () => {
    const container = { columns: 2, rows: 1, columnGap: 'auto' as const, rowGap: 'auto' as const }
    const positions = calcContainerPositionScaled(layout as any, container, 2)
    expect(positions[1].translate[0]).toBe((400 - 60) / 2 + 60)
  })

  it('留白或間隔佔滿空間時，面板仍有有限且可逆的縮放', () => {
    const container = { columns: 2, rows: 2, columnGap: 100, rowGap: 100 }
    const empty = calcContainerPositionScaled({ ...layout, width: 0, height: 0 }, container, 4)
    expect(empty[3].scale).toEqual([0.5, 0.5])
    expect(empty[3].translate).toEqual([0, 0])
    const small = calcContainerPositionScaled({ ...layout, width: 80, height: 60 }, container, 4)
    expect(small[3].translate).toEqual([79, 59])
    expect(small[3].scale).toEqual([1 / 80, 1 / 60])
  })

  it('container 格數不足時自動計算欄列數', () => {
    const container = { columns: 1, rows: 1, columnGap: 0, rowGap: 0 }
    expect(calcContainerPositionScaled(layout as any, container, 4)).toHaveLength(4)
  })
})

describe('getTickTextTransform', () => {
  it('不旋轉時只保留抵消外層變形的部分', () => {
    expect(getTickTextTransform('scale(2)', 0, 3, 4)).toBe('scale(2)')
  })

  it('以文字錨點為中心旋轉', () => {
    expect(getTickTextTransform('scale(2)', -45, 3, 4)).toBe('scale(2) translate(3px, 4px) rotate(-45deg) translate(-3px, -4px)')
  })
})

describe('parseTickFormatValue', () => {
  it('字串格式以 d3.format 處理，函式則直接呼叫', () => {
    expect(parseTickFormatValue(1234.5, ',.1f')).toBe('1,234.5')
    expect(parseTickFormatValue(3, (v: any) => `#${v}`)).toBe('#3')
  })
})
