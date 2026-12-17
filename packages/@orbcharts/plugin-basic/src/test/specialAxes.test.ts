import { describe, expect, it } from 'vitest'
import { DistributionPlot, type DistributionPlotAllLayerParams } from '../plugins/DistributionPlot'
import { TimelinePlot, type TimelinePlotAllLayerParams } from '../plugins/TimelinePlot'
import { RacingPlot, type RacingPlotAllLayerParams } from '../plugins/RacingPlot'
import { histogramRowBounds } from '../plugins/DistributionPlot/graphics'
import { frequencyTicks } from '../plugins/DistributionPlot/layers/ValueAxis'
import { resolveAxisStyle, resolveVisibility } from '../utils/axis/resolveParams'
import { NUMERIC_AXIS_STYLE } from '../const/axisDefaults'

describe('DistributionPlot axis roles', () => {
  it('uses short ticks only for intervals and the usual numeric grid for counts', () => {
    expect(resolveVisibility(NUMERIC_AXIS_STYLE, 'bins')).toEqual({ tickVisible: true, gridLineVisible: false })
    expect(resolveVisibility(NUMERIC_AXIS_STYLE, 'primary')).toEqual({ tickVisible: false, gridLineVisible: true })
    expect(histogramRowBounds(100)).toEqual({ top: 9, bottom: 91 })
    expect(histogramRowBounds(0)).toEqual({ top: 0, bottom: 0 })
  })

  it('selects whole frequencies before formatting, even for a small count domain', () => {
    expect(frequencyTicks(0, 200, 14, true)).toEqual([])
    expect(frequencyTicks(1, 200, 14, true)).toEqual([0, 1])
    expect(frequencyTicks(4, 200, 14, true)).toEqual([0, 1, 2, 3, 4])
    const ticks = frequencyTicks(123, 200, 14, true)
    expect(ticks.length).toBeGreaterThan(2)
    expect(ticks.every(Number.isInteger)).toBe(true)
    expect(new Set(ticks).size).toBe(ticks.length)
  })

  it('reduces frequency labels as rows shrink and avoids the neighboring zero', () => {
    expect(frequencyTicks(4, 0, 14, true)).toEqual([])
    expect(frequencyTicks(4, 60, 14, false)).toEqual([0, 2, 4])
    expect(frequencyTicks(4, 60, 14, true)).toEqual([0, 2])
    expect(frequencyTicks(4, 60, 20, true)).toEqual([0])
  })

  it('retains raw auto and boolean settings across histogram changes', () => {
    const plot = new DistributionPlot({ Histogram: {}, BoxPlot: {}, ValueAxis: {} })
    const axis = () => (plot.getParams() as DistributionPlotAllLayerParams).ValueAxis
    expect(axis()).toMatchObject({ tickVisible: 'auto', gridLineVisible: 'auto', tickPadding: 20 })
    plot.updateParams({ ValueAxis: { gridLineVisible: true } })
    expect(resolveVisibility(axis(), 'bins')).toEqual({ tickVisible: true, gridLineVisible: true })
    plot.updateParams({ ValueAxis: { gridLineVisible: 'auto', tickVisible: false } })
    expect(resolveVisibility(axis(), 'bins')).toEqual({ tickVisible: false, gridLineVisible: false })
    plot.updateParams({ ValueAxis: { tickVisible: 'auto' } })
    expect(axis()).toMatchObject({ tickVisible: 'auto', gridLineVisible: 'auto' })
    plot.destroy()
  })
})

describe('Legacy time and racing switches', () => {
  it('keeps TimeAxis short ticks for an explicit legacy switch and lets auto restore the grid', () => {
    const plot = new TimelinePlot({ TimeAxis: { tickLineVisible: true, tickLineDashArray: '2 2' } })
    const style = () => resolveAxisStyle((plot.getParams() as TimelinePlotAllLayerParams).TimeAxis, 'time')
    expect(style()).toMatchObject({ tickVisible: true, gridLineVisible: false, tickDashArray: '2 2' })
    plot.updateParams({ TimeAxis: { tickVisible: 'auto', gridLineVisible: 'auto' } })
    expect(style()).toMatchObject({ tickVisible: false, gridLineVisible: true })
    plot.destroy()
  })

  it('restores a racing zero line independently of legacy full lines', () => {
    const plot = new RacingPlot({ ValueAxis: { tickFullLine: true, tickColorType: 'positive' } })
    const style = () => resolveAxisStyle((plot.getParams() as RacingPlotAllLayerParams).ValueAxis, 'primary')
    expect(style()).toMatchObject({ gridLineColorType: 'positive', zeroLineVisible: false })
    plot.updateParams({ ValueAxis: { zeroLineVisible: true, gridLineColorType: 'secondary' } })
    expect(style()).toMatchObject({ gridLineColorType: 'secondary', zeroLineVisible: true })
    plot.destroy()
  })
})
