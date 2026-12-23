import { describe, expect, it } from 'vitest'
import type { PluginInfo } from '@orbcharts/core'
import { legendLayers, reportLegendGroups, type LegendMark } from '../../../../shared/legendSymbols'
import { legendPosition, packLegend } from '../baseLayers/legendLayout'
import { Legend } from '../plugins/Legend/Legend'
import type { LegendAllLayerParams, LegendLegendParams } from '../plugins/Legend/types'
import { isLegendSymbol, legendSources, plotSymbol, resolveLegendParams, symbolLookup, symbolSize } from '../plugins/Legend/symbols'

function params(options: Partial<LegendLegendParams>) {
  const legend = new Legend({ Legend: options })
  const snapshot = legend.getParams() as LegendAllLayerParams
  legend.destroy()
  return resolveLegendParams(snapshot.Legend)
}

function source(marks: Record<string, LegendMark>, options: PluginInfo['params'] = {}): PluginInfo {
  const shared = {}
  const layers = legendLayers(marks)
  layers.publish(patch => Object.assign(shared, patch))
  return {
    id: 'plot', name: 'CustomPlot', elementType: 'svg', layerElementTypes: {},
    shared, shownLayers: layers.dataLayers, hasVisibleDataLayer: true, params: { datasetIndex: 0, ...options }
  }
}

describe('Legend symbols', () => {
  it('distinguishes defaults from explicit legacy keys and lets each new key win', () => {
    expect(params({})).toMatchObject({ symbol: 'auto', symbolWidth: 'auto', symbolHeight: 'auto', colorBarThickness: 14 })
    expect(params({ listRectRadius: 0 })).toMatchObject({ symbol: 'rect' })
    const legacy = { listRectWidth: 22, listRectHeight: 6, listRectRadius: 3 }
    expect(params(legacy)).toMatchObject({
      symbol: 'rect', symbolWidth: 22, symbolHeight: 6, symbolRectRadius: 3, colorBarThickness: 6
    })
    const modern = { symbol: 'auto', symbolWidth: 'auto', symbolHeight: 12, symbolRectRadius: 0, colorBarThickness: 14 } as const
    expect(params({ ...legacy, ...modern })).toMatchObject(modern)
  })

  it('uses shape-specific sizes and validates the public names', () => {
    const auto = params({})
    expect(symbolSize('line', auto)).toEqual({ width: 24, height: 2 })
    expect(symbolSize('lineHollowCircle', auto)).toEqual({ width: 24, height: 10 })
    expect(symbolSize('triangle', { symbolWidth: 0, symbolHeight: 8 })).toEqual({ width: 0, height: 8 })
    expect(['auto', 'rect', 'circle', 'hollowCircle', 'line', 'lineCircle', 'lineHollowCircle', 'area', 'triangle'].every(isLegendSymbol)).toBe(true)
    expect(['constructor', 'square', '__proto__', 42, undefined].some(isLegendSymbol)).toBe(false)
  })

  it('composes visible layers within one plot, ignoring highlight-only points', () => {
    const plot = source({ A: 'area', P: 'point', L: 'line', H: 'hull' }, {
      P: { fillColorType: 'background', strokeWidth: 2 }, L: { lineDashArray: '2 4' }
    })
    expect(plotSymbol(plot)).toEqual({ shape: 'area', outline: true, marker: 'hollowCircle', dash: '2 4' })
    plot.shownLayers = ['L', 'P']
    expect(plotSymbol(plot)).toEqual({ shape: 'lineHollowCircle', dash: '2 4' })
    plot.params.P.onlyShowHighlighted = true
    expect(plotSymbol(plot)).toEqual({ shape: 'line', dash: '2 4' })
    plot.shownLayers = ['P', 'H']
    expect(plotSymbol(plot).shape).toBe('area')
    plot.params.P = { fillColorType: 'data' }
    expect(plotSymbol(plot).shape).toBe('circle')
  })

  it('reads embedded markers and allows a secondary extension to add a layer', () => {
    const plot = source({ L: 'racingLine' }, { L: { pointVisible: true, pointRadius: 4, pointFillColorType: 'background' } })
    expect(plotSymbol(plot).shape).toBe('lineHollowCircle')
    legendLayers({ Hexbin: 'rect' }).publish(patch => Object.assign(plot.shared, patch))
    expect(plotSymbol(plot).shape).toBe('lineHollowCircle')
    plot.shownLayers = ['Hexbin']
    expect(plotSymbol(plot).shape).toBe('rect')
    expect(plotSymbol(source({ R: 'radar' }, { R: { fillVisible: false, pointVisible: true, pointRadius: 4 } })).shape).toBe('lineCircle')
    expect(plotSymbol(source({ G: 'indicator' }, { G: { indicatorType: 'triangle' } })).shape).toBe('triangle')
  })

  it('matches actual dataset, series and category and handles conflicting labels', () => {
    const a = { datasetIndex: 0, series: 'A', category: 'One' }
    const b = { datasetIndex: 0, series: 'B', category: 'Two' }
    const c = { ...b, datasetIndex: 1 }
    const first = source({ L: 'line' }, { visibleSeries: ['A'] })
    const second = source({ P: 'circle' })
    const third = source({ T: 'triangle' }, { datasetIndex: 1 })
    const update = (patch: Record<string, unknown>) => Object.assign(second.shared, patch)
    reportLegendGroups(update, [[{ ...a, visible: false }, b]])
    const sources = legendSources([first, second, third])
    const lookup = symbolLookup(sources, false)
    expect(lookup([a]).shape).toBe('line')
    expect(lookup([b]).shape).toBe('circle')
    expect(lookup([c]).shape).toBe('triangle')
    expect(lookup([b, c]).shape).toBe('rect')
    expect(symbolLookup(sources, true)([{ ...b, category: 'One' }]).shape).toBe('rect')
    reportLegendGroups(update, [[a, b]])
    expect(second.shared.legendKeys).toBeUndefined()
    first.hasVisibleDataLayer = false
    expect(symbolLookup(legendSources([first, second]), false)([a]).shape).toBe('circle')
  })
})

describe('Legend placement', () => {
  it('wraps rows and columns based on actual extents including gaps', () => {
    const items = [{ width: 20, height: 10 }, { width: 32, height: 15 }, { width: 16, height: 20 }]
    const rows = packLegend(items, true, 56, 4)
    expect(rows).toMatchObject({ width: 56, height: 39 })
    expect(rows.placed[2]).toMatchObject({ x: 0, y: 19 })
    const columns = packLegend(items, false, 29, 4)
    expect(columns).toMatchObject({ width: 52, height: 29 })
    expect(columns.placed[2]).toMatchObject({ x: 36, y: 0 })
    const layout = { rootWidth: 100, rootHeight: 80 }
    expect(legendPosition('right-end', 5, layout, columns.width, columns.height)).toEqual({ x: 43, y: 46 })
    expect(legendPosition('bottom', 5, layout, rows.width, rows.height)).toEqual({ x: 22, y: 36 })
  })
})
