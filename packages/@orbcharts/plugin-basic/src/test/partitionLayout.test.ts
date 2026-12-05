import { describe, expect, it } from 'vitest'
import { funnelStages, waffleCounts } from '../plugins/PartitionPlot/partitionLayout'

describe('PartitionPlot 版面', () => {
  it('累計取整分配 100 格，略過負值與零', () => {
    expect(waffleCounts([2, 3], 20, 'percentage', 10)).toEqual([4, 6])
    expect(waffleCounts([2, 3], 20, 'count', 10)).toEqual([2, 3])
    expect(waffleCounts([2.4, 6, 2], 5, 'count', 10.4)).toEqual([2, 3, 0])
    expect(waffleCounts([1, -1, 1, 0, 1], 100, 'percentage', 3)).toEqual([33, 0, 34, 0, 33])
    expect(waffleCounts([0, -1], 100, 'percentage', 0)).toEqual([0, 0])
  })
  it('漏斗由大到小排列，相鄰寬度連續，轉換率以上一階段為基準', () => {
    const rows = [20, 0, 100, 80].map(value => ({ value }))
    const stages = funnelStages(rows)
    expect(stages.map(d => d.datum.value)).toEqual([100, 80, 20])
    expect(stages.map(d => d.conversion)).toEqual([1, 0.8, 0.25])
    expect(stages[0].bottom).toBe(stages[1].top)
    expect(rows[0].value).toBe(20)
  })
})
