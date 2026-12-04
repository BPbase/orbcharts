import { describe, it, expect } from 'vitest'
import { linearRegression } from '../plugins/ScatterPlot/linearRegression'
import { layoutPointLabels } from '../plugins/ScatterPlot/labelLayout'

describe('散佈圖線性迴歸', () => {
  it('以全部觀測值計算最小平方線，忽略無效值', () => {
    const fit = linearRegression([{ x: 4, y: 2 }, { x: 0, y: 0 }, { x: 2, y: 4 }, { x: NaN, y: 0 }])
    expect(fit).toEqual({ x1: 0, y1: 1, x2: 4, y2: 3 })
  })
  it('支援接近的大數與水平線，略過無法擬合的垂直線與空資料', () => {
    const x = 1e14
    expect(linearRegression([{ x, y: 3 }, { x: x + 1, y: 3 }])).toEqual({ x1: x, y1: 3, x2: x + 1, y2: 3 })
    expect(linearRegression([{ x, y: 1 }, { x, y: 3 }])).toBeNull()
    expect(linearRegression([])).toBeNull()
  })
})
it('同座標的標籤在面板內避讓，重繪時位置一致', () => {
  const anchors = Array.from({ length: 4 }, (_, i) => ({ id: String(i), text: 'test', width: 30, px: 60, py: 50, color: 'black' }))
  const place = () => layoutPointLabels(anchors, 180, 140, 12)
  const labels = place()
  expect(place()).toEqual(labels)
  expect(labels).toHaveLength(4)
  labels.forEach((d, i) => {
    expect(d.y).toBeGreaterThanOrEqual(8)
    expect(d.y).toBeLessThanOrEqual(132)
    expect(labels.slice(i + 1).some(b => Math.abs(b.y - d.y) < 16 && Math.abs(b.x - d.x) < 34)).toBe(false)
  })
})
