import { describe, expect, it } from 'vitest'
import { accumulateSeries, centerStackSeries, mosaicCells, waterfallSteps } from '../plugins/GridPlot/specialLayout'
import { calcStackLayout } from '../utils/stackLayout'

const sample = (value: number | null, category: string, visible = true) => ({ value, category, visible })

describe('瀑布與累計折線', () => {
  const rows = [sample(15, '收入'), sample(100, '隱藏', false), sample(-6, '費用'), sample(null, '缺值'), sample(9, '小計'), sample(-12, '退款')]
  it('正負值跨越零點，小計由零起算且不重複加入下一段', () => {
    expect(waterfallSteps(rows, new Set(['小計']))).toEqual([
      { start: 0, end: 15, subtotal: false }, null, { start: 15, end: 9, subtotal: false }, null,
      { start: 0, end: 9, subtotal: true }, { start: 9, end: -3, subtotal: false }
    ])
  })
  it('累計原順序的可見值，忽略缺值且保留原始資料', () => {
    expect(accumulateSeries(rows, 'sum').map(d => d.value)).toEqual([15, null, 9, null, 18, 6])
    expect(accumulateSeries(rows, 'none')).toBe(rows)
    expect(rows[2].value).toBe(-6)
  })
  it('百分比以整個系列的可見總和為分母，零總和沒有百分比', () => {
    const values = [sample(6, '甲'), sample(2, '乙'), sample(100, '丙', false)]
    expect(accumulateSeries(values, 'percent').map(d => d.value)).toEqual([0.75, 1, null])
    expect(accumulateSeries([sample(2, '甲'), sample(-2, '乙')], 'percent').map(d => d.value)).toEqual([null, null])
    expect(accumulateSeries([], 'percent')).toEqual([])
  })
})
describe('馬賽克與李克特堆疊', () => {
  it('依類別順序分配欄寬、依欄內占比分配高度，略過非正面積', () => {
    const cells = mosaicCells([{ categoryIndex: 2, value: 6 }, { categoryIndex: 0, value: 2 },
      { categoryIndex: 2, value: 2 }, { categoryIndex: 1, value: -2 }])
    expect(cells.map(({ left, right, bottom, top }) => [left, right, bottom, top])).toEqual([
      [0, 0.2, 0, 1], [0.2, 1, 0, 0.75], [0.2, 1, 0.75, 1]
    ])
    expect(mosaicCells([{ categoryIndex: 0, value: 0 }])).toEqual([])
  })
  it('中立值橫跨零點，其他系列保留方向與大小', () => {
    const rows = [['反對', -8], ['贊成', 16], ['中立', 4]].map(([series, value]) => [{ series: String(series), value: Number(value), visible: true }])
    const layout = calcStackLayout(rows, { normalize: false, groups: 'all', offset: 'none' })
    centerStackSeries(layout, rows, '中立')
    expect(layout.data.map(([p]) => [p.stackStart, p.stackEnd])).toEqual([[-2, -10], [2, 18], [-2, 2]])
  })
})
