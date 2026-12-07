import { describe, expect, it } from 'vitest'
import type { Theme } from '@orbcharts/core'
import type { ComputedDatumMultivariate } from '../types/ComputedData'
import { bandMarks, candleMarks, candleOutline, type Projection } from '../plugins/RangePlot/rangeGeometry'

const colors = {
  sequential: ['#fff', '#00f'],
  diverging: ['#f00', '#fff', '#00f'],
  trendColors: { red: 'red', green: 'green' },
  data: ['blue'], dataContrast: ['white'], positive: 'green', negative: 'red', primary: 'gray', secondary: 'silver', background: 'white'
}
const theme: Theme = { colorScheme: 'light', colors: { light: colors, dark: colors }, fontSize: 12 }

function datum(categoryIndex: number, values: (number | null)[]): ComputedDatumMultivariate {
  return { id: String(categoryIndex), index: categoryIndex, series: 'Prices', seriesIndex: 0, category: String(categoryIndex),
    categoryIndex, name: '', data: {}, value: null, color: 'blue', visible: true, modelType: 'multivariate',
    multivariate: values.map((value, index) => ({ value, index, name: String(index) })) }
}

function project(rows: ComputedDatumMultivariate[][], indexes: number[]): Projection {
  return { rows, indexes, x: i => i * 10, y: v => 100 - v, theme }
}

describe('Candlestick', () => {
  it('依維度對應取開高低收，依漲跌或平盤決定顏色', () => {
    const rows = [[datum(0, [12, 7, 4, 14]), datum(1, [6, 9, 4, 14]), datum(2, [8, 8, 4, 14])]]
    const marks = candleMarks(project(rows, [1, 3, 2, 0]))
    expect(marks.map(m => m.color)).toEqual(['green', 'red', 'gray'])
    expect(marks[0].points.map(p => p[1])).toEqual([86, 86, 88, 88, 93, 93, 96, 96, 93, 93, 88, 88])
    expect(marks[2].points[4][1] - marks[2].points[3][1]).toBe(1)
  })
  it('缺值、非有限數與矛盾的最高最低價皆略過', () => {
    for (const v of [[null, 3, 1, 2], [2, Infinity, 1, 2], [4, 3, 1, 2], [2, 3, 3, 2]]) {
      expect(candleMarks(project([[datum(0, v)]], [0, 1, 2, 3]))).toEqual([])
    }
  })
  it('同類別的多個序列並排，反向數值刻度也保留影線', () => {
    const d = datum(0, [2, 4, 0, 3])
    const [a, b] = candleMarks(project([[d], [d]], [0, 1, 2, 3]))
    expect(Math.max(...a.points.map(p => p[0]))).toBeLessThan(Math.min(...b.points.map(p => p[0])))
    expect(candleOutline(10, 5, 4, 8, 2, 6).map(p => p[1])).toContain(8)
    expect(candleOutline(10, 5, 4, 8, 2, 6)[0][1]).toBe(2)
  })
})

describe('RangeArea', () => {
  it('排序後連接上下界，兩側共用中點，端點任意順序', () => {
    const [a, b] = bandMarks(project([[datum(1, [10, 20]), datum(0, [12, 4])]], [0, 1]), 0.4)
    expect(a.points[2]).toEqual([5, 84])
    expect(a.points[2]).toEqual(b.points[0])
    expect(a.points[3]).toEqual(b.points[5])
    expect(b.points[1]).toEqual([10, 80])
    expect(a.opacity).toBe(0.4)
  })
  it('缺失類別與無效端點會中斷色帶，孤立觀測仍有寬度', () => {
    const marks = bandMarks(project([[datum(0, [1, 2]), datum(1, [null, 3]), datum(2, [3, 6]), datum(4, [4, 5])]], [0, 1]), 1)
    expect(marks.map(m => [m.points[0][0], m.points[2][0]])).toEqual([[-0.5, 0.5], [19.5, 20.5], [39.5, 40.5]])
  })
})
