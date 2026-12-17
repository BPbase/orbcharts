import { bin, quantile } from 'd3'
import { describe, expect, it } from 'vitest'
import type { ModelDatumMultivariate } from '@orbcharts/core'
import { summarizeBox, distributionBins, jitterFraction } from '../plugins/DistributionPlot/statistics'
import { computeDistribution } from '../plugins/DistributionPlot/contextObservables'
import { DEFAULT_DISTRIBUTION_PLOT_PARAMS as params } from '../plugins/DistributionPlot/defaults'

const sample = (name: string, values: number[], series = 'A'): ModelDatumMultivariate => ({
  id: name, index: 0, modelType: 'multivariate', series, seriesIndex: 0, name, category: name,
  categoryIndex: 0, data: {}, value: null, color: '#369',
  multivariate: values.map((value, index) => ({ index, name: String(index), value }))
})

describe('DistributionPlot 統計', () => {
  it('空資料仍依直方圖開關決定 X 軸角色', () => {
    for (const count of [undefined, 'auto', 3] as const) {
      const model = computeDistribution([], params, count, 'auto', false)
      expect(model.histogramActive).toBe(count !== undefined)
      expect(model.maxCount).toBe(0)
    }
  })
  it('自動與指定箱數均符合 d3，包括邊界值、重複值與空箱', () => {
    const values = [-3, -2, -1, 0, 0, 3, 9]
    for (const count of ['auto', 5] as const) {
      const reference = bin()
      if (count !== 'auto') reference.thresholds(count)
      const actual = distributionBins(values.map(value => ({ value })), count)
      expect(actual.map(b => [b.x0, b.x1, b.map(s => s.value)]))
        .toEqual(reference(values).map(b => [b.x0, b.x1, [...b]]))
    }
  })
  it('使用 d3 分位數，以 1.5 IQR 判定離群值，涵蓋常數與無效樣本', () => {
    const values = [99, 4, 3, 3, 2, 1, -100, NaN]
    expect(summarizeBox(values)).toEqual({ low: 1, q1: quantile(values, 0.25), median: 3, q3: quantile(values, 0.75), high: 4 })
    expect(summarizeBox([4])).toEqual({ low: 4, q1: 4, median: 4, q3: 4, high: 4 })
    expect(summarizeBox([Infinity])).toBeUndefined()
  })
  it('不同系列共用箱邊界，篩選同步套用至箱數與統計', () => {
    const rows = [[sample('a', [1]), sample('b', [30])], [sample('c', [1], 'B')]]
    const model = computeDistribution(rows, { ...params, visibleFilter: d => d.id !== 'b' }, 3, 'auto', true)
    expect(model.groups.map(g => g.bins.map(b => b.low))).toEqual([[1], [1]])
    expect(model.groups.map(g => g.boxes[0].summary.median)).toEqual([1, 1])
    expect(model.domain[0]).toBeLessThan(model.domain[1])
  })
  it('依名稱與索引讀入五數摘要，略過順序錯誤的列，數值軸採用鬚端', () => {
    const rows = [[sample('ok', [2026, 1, 2, 3, 4, 5]), sample('bad', [2025, 1, 3, 2, 4, 5])]]
    const model = computeDistribution(rows, params, undefined, ['1', 2, 3, 4, 5], false)
    expect(model.domain).toEqual([1, 5])
    expect(model.groups[0].boxes.map(b => b.summary)).toEqual([{ low: 1, q1: 2, median: 3, q3: 4, high: 5 }])
  })
  it('相同樣本的抖動位置可重現', () => {
    const offsets = Array.from({ length: 20 }, (_, i) => jitterFraction('sample-' + i))
    expect(Math.max(...offsets) - Math.min(...offsets)).toBeGreaterThan(0.7)
    expect(jitterFraction('one')).toBe(jitterFraction('one'))
    expect(jitterFraction('one')).not.toBe(jitterFraction('two'))
    expect(Math.abs(jitterFraction('one'))).toBeLessThanOrEqual(0.5)
  })
})
