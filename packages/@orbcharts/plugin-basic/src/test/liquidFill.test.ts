import { describe, expect, it } from 'vitest'
import { calcLiquidRatio, liquidWavePath, circlePath, interpolateLevel } from '../plugins/PartitionPlot/liquidFill'

// 解析路徑中的座標點
const points = (path: string) => (path.match(/-?\d+(\.\d+)?,-?\d+(\.\d+)?/g) ?? []).map(p => p.split(',').map(Number))

describe('calcLiquidRatio', () => {
  it('正數總和 / targetValue，負值與 null 不計', () => {
    expect(calcLiquidRatio([30, 20, -10, null], 100)).toBeCloseTo(0.5)
  })
  it('可超過 1（標籤顯示實際比例）', () => {
    expect(calcLiquidRatio([150], 100)).toBeCloseTo(1.5)
  })
  it('targetValue 不大於 0 時為 0', () => {
    expect(calcLiquidRatio([10], 0)).toBe(0)
  })
})

describe('liquidWavePath', () => {
  const base = { radius: 100, amplitude: 6, waveCount: 2, phase: 0 }

  it('水位為 0 時沒有路徑', () => {
    expect(liquidWavePath({ ...base, level: 0 })).toBe('')
  })

  it('水面的高度依水位決定（y 往下為正，平均值為水面）', () => {
    const wave = points(liquidWavePath({ ...base, level: 0.25 }))
    const surface = wave.slice(0, -2) // 去掉下緣兩個點
    const meanY = surface.reduce((sum, [, y]) => sum + y, 0) / surface.length
    expect(meanY).toBeCloseTo(50, 0) // 100 - 200 * 0.25
    const ys = surface.map(([, y]) => y)
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(12, 0) // 波高 6 的上下
  })

  it('水位為 1 時沒有波浪，水面在頂端', () => {
    const surface = points(liquidWavePath({ ...base, level: 1 })).slice(0, -2)
    surface.forEach(([, y]) => expect(y).toBeCloseTo(-100))
  })

  it('左右超出圓一個波長，讓水平位移時不露出邊緣', () => {
    const xs = points(liquidWavePath({ ...base, level: 0.5 })).map(([x]) => x)
    expect(Math.min(...xs)).toBeLessThanOrEqual(-200)
    expect(Math.max(...xs)).toBeGreaterThanOrEqual(200)
  })

  it('phase 為 1 時與 0 相同（一個波長的週期）', () => {
    expect(liquidWavePath({ ...base, level: 0.5, phase: 1 })).toBe(liquidWavePath({ ...base, level: 0.5, phase: 0 }))
  })
})

describe('circlePath / interpolateLevel', () => {
  it('圓的路徑', () => {
    expect(circlePath(0)).toBe('')
    expect(circlePath(10)).toContain('A10,10')
  })
  it('補間水位並限制 t 在 0–1', () => {
    expect(interpolateLevel(0.2, 0.6, 0.5)).toBeCloseTo(0.4)
    expect(interpolateLevel(0.2, 0.6, 2)).toBeCloseTo(0.6)
  })
})
