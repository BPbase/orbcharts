import { describe, expect, it } from 'vitest'
import { partitionPanels } from '../plugins/PartitionPlot/contextObservables'
import { DEFAULT_PARTITION_PLOT_PLUGIN_PARAMS as defaults } from '../plugins/PartitionPlot/defaults'
import type { ComputedDatumSeries } from '../types/ComputedData'

describe('PartitionPlot panels', () => {
  const row = (series: string, name: string, category: string, seq: number) =>
    ({ series, name, category, seq } as ComputedDatumSeries)
  const a = row('A', 'first', 'north', 2)
  const b = row('A', 'second', 'south', 1)
  const c = row('B', 'first', 'south', 0)
  const input = [[a, b], [c]]
  it('uses the chosen field and sorts each panel by sequence', () => {
    expect(partitionPanels(input, 'category')).toEqual([[a], [c, b]])
    expect(partitionPanels(input, 'series')).toEqual([[b, a], [c]])
    expect(partitionPanels(input, 'name')).toEqual([[c, a], [b]])
    expect(partitionPanels(input, 'none')).toEqual([[c, b, a]])
    expect(partitionPanels([], 'none')).toEqual([[]])
  })
  it('merges the original observations when returning to none', () => {
    expect(defaults.separateBy).toBe('none')
    expect(defaults).not.toHaveProperty('separateName')
    expect(defaults).not.toHaveProperty('separateSeries')
    expect(partitionPanels(partitionPanels(input, 'name'), defaults.separateBy)).toEqual([[c, b, a]])
  })
})
