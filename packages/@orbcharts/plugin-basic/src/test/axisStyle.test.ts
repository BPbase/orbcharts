import { describe, expect, it } from 'vitest'
import { type PluginInfo, validateObject } from '@orbcharts/core'
import { scaleLinear } from 'd3'
import { GridPlot } from '../plugins/GridPlot/GridPlot'
import type { GridPlotAllLayerParams, GridPlotValueAxisParams, GridPlotCategoryAxisParams } from '../plugins/GridPlot/types'
import { categoryPartnerOpposite, valueAxisPlacement } from '../utils/axis/placement'
import { axisRequiredPadding, ceilOverflow } from '../utils/requiredPadding'
import { resolveAxisStyle } from '../utils/axis/resolveParams'
import { resolveLines, zeroPosition, type AxisSegment } from '../utils/axis/resolveLines'
import { tickAnchor } from '../utils/axis/tickAnchor'
import { axisStyleRules } from '../utils/axis/validator'

function readAxes(options: { CategoryAxis?: Partial<GridPlotCategoryAxisParams>, ValueAxis?: Partial<GridPlotValueAxisParams> }) {
  const plot = new GridPlot(options)
  const params = plot.getParams() as GridPlotAllLayerParams
  plot.destroy()
  return params
}

function numeric(options: Partial<GridPlotValueAxisParams>) {
  return resolveAxisStyle(readAxes({ ValueAxis: options }).ValueAxis, 'primary')
}

function category(options: Partial<GridPlotCategoryAxisParams>, mode: 'time' | 'discrete') {
  return resolveAxisStyle(readAxes({ CategoryAxis: options }).CategoryAxis, mode)
}

describe('GridPlot axis defaults and compatibility', () => {
  it.each([
    [false, false, false, false],
    [false, true, false, false],
    [true, false, true, false],
    [true, true, false, true]
  ])('interprets tickLineVisible=%s tickFullLine=%s', (tickLineVisible, tickFullLine, tickVisible, gridLineVisible) => {
    expect(numeric({ tickLineVisible, tickFullLine }))
      .toMatchObject({ tickVisible, gridLineVisible, zeroLineVisible: false })
  })

  it('respects historical defaults, styles and per-field precedence', () => {
    expect(category({ tickLineVisible: true, tickLineDashArray: '2 2' }, 'discrete'))
      .toMatchObject({ tickVisible: true, gridLineVisible: false, tickDashArray: '2 2' })
    expect(numeric({ tickLineVisible: true, tickColorType: 'positive',
      tickLineDashArray: '2 2', zeroLineVisible: true }))
      .toMatchObject({ gridLineVisible: true, gridLineColorType: 'positive', gridLineDashArray: '2 2', zeroLineVisible: true })
    expect(numeric({ tickColorType: 'positive', gridLineColorType: 'secondary',
      tickLineDashArray: '3 3', gridLineDashArray: 'none' }))
      .toMatchObject({ gridLineColorType: 'secondary', gridLineDashArray: 'none', zeroLineVisible: true })
    expect(category({ gridLineVisible: false }, 'time').gridLineVisible).toBe(false)
    expect(category({}, 'time').gridLineVisible).toBe(true)
    expect(category({}, 'discrete').gridLineVisible).toBe(false)
  })

  it('retains explicit values even when equal to defaults across patches in either order', () => {
    for (const reverse of [true, false]) {
      const patches = [{ tickFullLine: false }, { gridLineVisible: true }]
      if (reverse) patches.reverse()
      const chart = new GridPlot({ ValueAxis: patches[0] })
      chart.updateParams({ ValueAxis: patches[1] })
      const { ValueAxis } = chart.getParams() as GridPlotAllLayerParams
      expect(resolveAxisStyle(ValueAxis, 'primary'))
        .toMatchObject({ tickVisible: true, gridLineVisible: true, zeroLineVisible: false })
      chart.destroy()
    }
  })

  it('keeps auto in all three snapshots, resolves booleans independently and restores auto over legacy fields', () => {
    const chart = new GridPlot({ CategoryAxis: {}, ValueAxis: {}, StackedValueAxis: {} })
    const axes = () => chart.getParams() as GridPlotAllLayerParams
    const auto = { tickVisible: 'auto', gridLineVisible: 'auto' } as const
    for (const axis of [axes().CategoryAxis, axes().ValueAxis, axes().StackedValueAxis]) {
      expect(axis).toMatchObject(auto)
    }
    chart.updateParams({ ValueAxis: { tickVisible: false, gridLineVisible: true } })
    expect(resolveAxisStyle(axes().ValueAxis, 'secondary')).toMatchObject({ tickVisible: false, gridLineVisible: true })
    chart.updateParams({ ValueAxis: { tickVisible: 'auto' } })
    expect(resolveAxisStyle(axes().ValueAxis, 'secondary')).toMatchObject({ tickVisible: true, gridLineVisible: true })
    chart.updateParams({ ValueAxis: { tickFullLine: true, ...auto } })
    const snapshot = axes().ValueAxis
    expect(resolveAxisStyle(snapshot, 'primary')).toMatchObject({ tickVisible: false, gridLineVisible: true })
    expect(resolveAxisStyle(snapshot, 'secondary')).toMatchObject({ tickVisible: true, gridLineVisible: false, zeroLineVisible: false })
    expect(snapshot).toMatchObject(auto)
    chart.updateParams({ ValueAxis: { tickFullLine: false } })
    expect(resolveAxisStyle(axes().ValueAxis, 'primary')).toMatchObject({ tickVisible: false, gridLineVisible: true })
    chart.destroy()
  })

  it('validates lengths and colors', () => {
    expect(validateObject({ tickVisible: 'auto', gridLineVisible: 'auto' }, axisStyleRules).status).toBe('success')
    expect(validateObject({ tickVisible: 'yes' }, axisStyleRules).status).toBe('error')
    expect(validateObject({ gridLineVisible: 1 }, axisStyleRules).status).toBe('error')
    expect(validateObject({ tickSize: 0 }, axisStyleRules).status).toBe('success')
    expect(validateObject({ tickSize: -1 }, axisStyleRules).status).toBe('error')
    expect(validateObject({ tickSize: NaN }, axisStyleRules).status).toBe('error')
    expect(validateObject({ gridLineColorType: 'invalid' }, axisStyleRules).status).toBe('error')
  })

  it('locates text anchors on all four sides independently of short marks', () => {
    expect(tickAnchor('top', 20)).toEqual({ textX: 0, textY: -20 })
    expect(tickAnchor('bottom', 20)).toEqual({ textX: 0, textY: 20 })
    expect(tickAnchor('left', 12)).toEqual({ textX: -12, textY: 0 })
    expect(tickAnchor('right', 12)).toEqual({ textX: 12, textY: 0 })
  })

  it('measures the larger of the text extent and the short mark', () => {
    const measure = (tickTextVisible: boolean, tickSize: number) => axisRequiredPadding({
      position: 'bottom', texts: ['item'], fontSizePx: 12, rotate: 0, tickPadding: 20,
      lineStyle: { ...category({}, 'discrete'), tickTextVisible, tickVisible: true, tickSize }
    }).bottom
    expect(measure(true, 6)).toBe(32)
    expect(measure(true, 40)).toBe(40)
    expect(measure(false, 6)).toBe(6)
    expect(measure(false, 0)).toBe(0)
  })
})

it('keeps SVG subpixel noise from alternating panel gaps without clipping fractional overflow', () => {
  expect([36.999878, 37, 37.000122].map(ceilOverflow)).toEqual([37, 37, 37])
  expect([37.001, 37.25, -0.001, 0].map(ceilOverflow)).toEqual([38, 38, 0, 0])
})

describe('GridPlot numeric axis placement', () => {
  const plot = (owner: number, datasetIndex = 0, opposite: boolean | 'auto' = 'auto'): PluginInfo => ({
    id: String(owner), name: 'GridPlot', elementType: 'svg', layerElementTypes: {},
    shownLayers: ['ValueAxis'], params: { direction: 'bottom-up', datasetIndex, ValueAxis: { opposite }, StackedValueAxis: { opposite } },
    shared: { gridScaleOwner: owner, plotArea: { x: 20, y: 20, width: 400, height: 200 } }
  })
  const role = (plots: PluginInfo[], owner: number) => valueAxisPlacement(plots, owner, 'ValueAxis')?.roles
  it('pairs categories with the local numeric axis independently of grid priority', () => {
    const a = plot(1, 0), b = plot(2, 1)
    expect(categoryPartnerOpposite([a, b], 1)).toBe(false)
    expect(categoryPartnerOpposite([a, b], 2)).toBe(true)
    expect(categoryPartnerOpposite([b], 2)).toBe(false)
    b.params.ValueAxis.opposite = true
    expect(categoryPartnerOpposite([b], 2)).toBe(true)
    b.shownLayers = ['ValueAxis', 'StackedValueAxis']
    b.params.StackedValueAxis.opposite = false
    expect(categoryPartnerOpposite([a, b], 2)).toBe(false)
    b.shownLayers = ['StackedValueAxis']
    b.params.StackedValueAxis.opposite = true
    expect(categoryPartnerOpposite([a, b], 2)).toBe(true)
    b.shownLayers = []
    expect(categoryPartnerOpposite([a, b], 2)).toBe(false)
  })
  it('separates side, dataset and stable declaration order from show order', () => {
    const a = plot(1, 0, true), b = plot(2, 1, false)
    expect(role([a], 1)).toEqual(['primary'])
    expect(role([a, b], 1)).toEqual(['secondary'])
    expect(role([plot(2, 1, false), plot(1, 0, false)], 1)).toEqual(['primary'])
    expect(role([plot(2), plot(1)], 1)).toEqual(['secondary'])
    expect(valueAxisPlacement([plot(1), plot(2, 1)], 2, 'ValueAxis')).toEqual({ opposite: true, roles: ['secondary'] })
    b.shownLayers = []
    expect(role([a, b], 1)).toEqual(['primary'])
    b.shownLayers = ['StackedValueAxis', 'ValueAxis']
    expect(valueAxisPlacement([b], 2, 'StackedValueAxis')?.roles).toEqual(['secondary'])
  })
  it('compares each actual panel and axis orientation separately', () => {
    const a = plot(1), b = plot(2)
    a.shared.plotArea = { x: 20, y: 20, width: 200, height: 200 }
    expect(role([a, b], 2)).toEqual(['primary'])
    b.shared.gridAxisPositions = [0, 200].map(x => ({ translate: [x, 0], scale: [0.5, 1] }))
    expect(role([a, b], 2)).toEqual(['secondary', 'primary'])
    b.params.direction = 'right-left'
    expect(role([a, b], 2)).toEqual(['primary', 'primary'])
  })
})

describe('line geometry', () => {
  it('locates zero independently of tick selection and checks the domain before clamping', () => {
    const scale = scaleLinear().range([100, 0]).clamp(true)
    expect(zeroPosition(scale.domain([-20, 60]))).toBe(75)
    expect(zeroPosition(scale.domain([0, 1]))).toBe(100)
    expect(zeroPosition(scale.domain([-1, 0]))).toBe(0)
    expect(zeroPosition(scale.domain([1, -1]))).toBe(50)
    expect(zeroPosition(scale.domain([1, 4]))).toBeUndefined()
    expect(zeroPosition(scale.domain([-4, -1]))).toBeUndefined()
  })

  const grid: AxisSegment = { role: 'grid', start: 0, end: 60, panel: 'a', source: 'y', position: 12, horizontal: true }
  const axis: AxisSegment = { ...grid, role: 'axis', start: 10, end: 50, source: 'x' }
  const zero: AxisSegment = { ...grid, role: 'zero', start: 20, end: 40, position: 12.00000001 }
  it('splits partially overlapping intervals and restores lower priorities on removal', () => {
    for (const order of [[zero, grid, axis], [axis, grid, zero]]) {
      const result = resolveLines(order)
      expect(result.get(grid)).toEqual([[0, 10], [50, 60]])
      expect(result.get(axis)).toEqual([[10, 20], [40, 50]])
      expect(result.get(zero)).toEqual([[20, 40]])
    }
    expect(resolveLines([grid, axis]).get(axis)).toEqual([[10, 50]])
    expect(resolveLines([grid]).get(grid)).toEqual([[0, 60]])
  })
  it('isolates panels and crossing lines and chooses stable sources for equal roles', () => {
    const winner = { ...grid, source: 'a' }
    const other = { ...grid, panel: 'b' }
    const cross = { ...grid, horizontal: false }
    const result = resolveLines([grid, winner, other, cross])
    expect(result.get(grid)).toEqual([])
    for (const line of [winner, other, cross]) expect(result.get(line)).toEqual([[0, 60]])
  })
})
