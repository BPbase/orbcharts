import { describe, expect, it } from 'vitest'
import type { PluginInfo } from '@orbcharts/core'
import { RangePlot, type RangePlotAllLayerParams } from '../plugins/RangePlot'
import { RankPlot, type RankPlotAllLayerParams } from '../plugins/RankPlot'
import { ScatterPlot, type ScatterPlotAllLayerParams } from '../plugins/ScatterPlot'
import { resolveRankAxisParams } from '../plugins/RankPlot/layers/RankAxis'
import { resolveXYAxes } from '../plugins/ScatterPlot/layers/XYAxes'
import { valueAxisPlacement } from '../utils/axis/placement'
import { resolveAxisStyle } from '../utils/axis/resolveParams'

describe('RangePlot, RankPlot and ScatterPlot axes', () => {
  it('keeps equally spaced categories discrete and translates former range settings independently', () => {
    const plot = new RangePlot({ CategoryAxis: {}, ValueAxis: { tickFullLine: false, tickLineDashArray: '2 2' } })
    const axes = () => plot.getParams() as RangePlotAllLayerParams
    expect(resolveAxisStyle(axes().CategoryAxis, 'discrete')).toMatchObject({
      axisLineVisible: false, tickVisible: false, gridLineVisible: false, tickPadding: 20
    })
    expect(resolveAxisStyle(axes().ValueAxis, 'primary')).toMatchObject({
      tickVisible: true, gridLineVisible: false, zeroLineVisible: false, tickDashArray: '2 2'
    })
    plot.updateParams({ ValueAxis: { gridLineVisible: 'auto', zeroLineVisible: true } })
    expect(resolveAxisStyle(axes().ValueAxis, 'primary')).toMatchObject({
      tickVisible: true, gridLineVisible: true, zeroLineVisible: true
    })
    plot.destroy()
  })

  it('resolves rank aliases per field and preserves explicit defaults after legacy patches', () => {
    const plot = new RankPlot({ RankAxis: { seriesLabelPadding: 0, seriesLabelColorType: 'positive' } })
    const rank = () => resolveRankAxisParams((plot.getParams() as RankPlotAllLayerParams).RankAxis)
    expect(rank()).toMatchObject({ tickPadding: 0, tickTextColorType: 'positive', tickVisible: false, gridLineVisible: false })
    plot.updateParams({ RankAxis: { tickPadding: 20, gridLineVisible: true } })
    plot.updateParams({ RankAxis: { seriesLabelPadding: 5, seriesLabelColorType: 'negative' } })
    expect(rank()).toMatchObject({ tickPadding: 20, tickTextColorType: 'negative', gridLineVisible: true })
    plot.updateParams({ RankAxis: { tickTextColorType: 'primary', gridLineVisible: 'auto' } })
    expect(rank()).toMatchObject({ tickTextColorType: 'primary', gridLineVisible: false })
    plot.destroy()
  })

  it('reads legacy XYAxes fields from the parent snapshot and leaves the other axis untouched', () => {
    const plot = new ScatterPlot({ XYAxes: { xAxis: { tickLineVisible: false } } })
    const read = () => (plot.getParams() as ScatterPlotAllLayerParams).XYAxes
    const axes = () => resolveXYAxes(read(), ['primary'], ['primary', 'secondary'])
    expect(axes().xAxis.lineStyles[0]).toMatchObject({ gridLineVisible: false, zeroLineVisible: false })
    expect(axes().yAxis.lineStyles[0]).toMatchObject({ tickVisible: false, gridLineVisible: true, zeroLineVisible: true })
    expect(axes().yAxis.lineStyles[1]).toMatchObject({ tickVisible: true, gridLineVisible: false, zeroLineVisible: true })
    plot.updateParams({ XYAxes: { xAxis: { gridLineVisible: 'auto' }, yAxis: { tickFullLine: false } } })
    expect(axes().xAxis.lineStyles[0]).toMatchObject({ gridLineVisible: true, zeroLineVisible: false })
    expect(axes().yAxis.lineStyles[0]).toMatchObject({ tickVisible: true, gridLineVisible: false, zeroLineVisible: false })
    expect(read().xAxis.gridLineVisible).toBe('auto')
    plot.destroy()
  })

  it('shares numeric grids across plugins only in matching panels and directions', () => {
    const panel = { x: 0, y: 0, width: 400, height: 200 }
    const plot = (name: string, id: number): PluginInfo => ({
      id: String(id), name, elementType: 'svg', layerElementTypes: {}, params: { datasetIndex: 0 },
      shownLayers: [name === 'ScatterPlot' ? 'XYAxes' : 'ValueAxis'],
      shared: { paddingOwner: id, plotArea: panel }
    })
    const range = plot('RangePlot', 1), scatter = plot('ScatterPlot', 2)
    const peers = [range, scatter]
    expect(valueAxisPlacement(peers, 2, 'xAxis')?.roles).toEqual(['primary'])
    expect(valueAxisPlacement(peers, 2, 'yAxis')?.roles).toEqual(['secondary'])
    range.params.valueAxisPosition = 'right'
    expect(valueAxisPlacement(peers, 1, 'RangeValueAxis')?.roles).toEqual(['secondary'])
    scatter.shared.plotArea = { ...panel, y: 200 }
    expect(valueAxisPlacement(peers, 1, 'RangeValueAxis')?.roles).toEqual(['primary'])
  })
})
