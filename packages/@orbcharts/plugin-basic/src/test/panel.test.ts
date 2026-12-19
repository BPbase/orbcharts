import { RangePlot } from '../plugins/RangePlot/RangePlot'
import { ScatterPlot } from '../plugins/ScatterPlot/ScatterPlot'
import { PartitionPlot } from '../plugins/PartitionPlot/PartitionPlot'
import { GridPlot } from '../plugins/GridPlot/GridPlot'
import { cartesianPanels } from '../utils/panel/cartesian'
import { isStackNormalized } from '../plugins/GridPlot/contextObservables'
import type { GridPlotAllLayerParams, GridPlotPluginParams } from '../plugins/GridPlot/types'
import type { ModelDatumGrid } from '@orbcharts/core'
import { describe, it, expect } from 'vitest'
import { groupPanels, separateByRule, SERIES_MODES, PARTITION_MODES } from '../utils/panel/grouping'
import { panelHeaderHeight, panelAxisPosition, panelAt, panelAreas, rebaseZoomOffset } from '../utils/panel/layout'

describe('panel grouping', () => {
  const a = { series: 'A', category: 'Q1', visible: false }
  const b = { series: 'B', category: 'Q1', visible: true }
  const c = { series: 'A', category: 'Q2', visible: true }
  it('keeps identity through visibility changes and reorders by first appearance', () => {
    const group = (items: typeof a[]) => groupPanels(items, 'series', d => d.series)
    const panels = group([a, b, c])
    expect(panels.map(p => p.items)).toEqual([[a, c], [b]])
    expect(group([b, a, c]).map(p => p.key)).toEqual([panels[1].key, panels[0].key])
    expect(group([a])).toEqual([{ key: panels[0].key, title: 'A', items: [a] }])
    expect(group([])).toEqual([])
  })
  it('keeps multiple series in a single panel and one empty slot in merged mode', () => {
    expect(groupPanels([a, b, c], 'category', d => d.category).map(p => p.items)).toEqual([[a, b], [c]])
    expect(groupPanels([], 'none', () => '')).toEqual([{ key: 'none', title: '', items: [] }])
  })
  it('validates each plot’s modes explicitly', () => {
    const series = separateByRule(SERIES_MODES)
    const partition = separateByRule(PARTITION_MODES)
    expect(['none', 'series', 'name', 'category', 'auto', 'dataset', true].map(series.test))
      .toEqual([true, true, false, false, false, false, false])
    expect(['name', 'category', 'series-name'].map(partition.test)).toEqual([true, true, false])
  })
  it('caps the two-line header at the available height', () => {
    expect([0, 18, 300].map(height => panelHeaderHeight(14, height))).toEqual([0, 18, 28])
  })
})

describe('panel parameters and pointer coordinates', () => {
  for (const [name, Plugin] of Object.entries({ ScatterPlot, PartitionPlot, RangePlot })) {
    it('round-trips the selected field without legacy flags in ' + name, () => {
      const plot = new Plugin({ PanelLabel: {} })
      const read = () => plot.getParams() as { separateBy: string, container: object }
      expect(read().separateBy).toBe('none')
      plot.updateParams({ separateBy: 'series', container: { columns: 2, rows: 2 } })
      const saved = JSON.stringify(read())
      expect(saved).not.toMatch(/separateName|separateSeries/)
      plot.updateParams({ separateBy: 'none' })
      expect(read().separateBy).toBe('none')
      expect(plot.getShownLayerNames()).toContain('PanelLabel')
      plot.updateParams(JSON.parse(saved))
      expect(read()).toMatchObject({ separateBy: 'series', container: { columns: 2, rows: 2 } })
      plot.destroy()
    })
  }

  it('only accepts a pointer inside a single populated panel', () => {
    const areas = [{ x: 12, y: 20 }, { x: 124, y: 20 }, { x: 12, y: 116 }]
      .map(area => ({ ...area, width: 96, height: 72 }))
    expect(panelAt(areas, 140, 72)).toBe(areas[1])
    expect(panelAt(areas, 20, 125)).toBe(areas[2])
    expect(panelAt(areas, 112, 72)).toBeUndefined()
    expect(panelAt(areas, 24, 108)).toBeUndefined()
    expect(panelAt(areas, 140, 125)).toBeUndefined()
    expect(panelAt([{ ...areas[0], width: 0 }], 12, 32)).toBeUndefined()
  })
})

describe('GridPlot panels', () => {
  it('uses one serializable setting, independent of layer visibility and stacking', () => {
    const plot = new GridPlot({ stackNormalize: true })
    const read = () => plot.getParams() as GridPlotPluginParams & GridPlotAllLayerParams
    expect(read()).not.toHaveProperty('separateSeries')
    expect(read().separateBy).toBe('none')
    expect(plot.getShownLayerNames()).not.toContain('PanelLabel')
    expect(isStackNormalized(read())).toBe(true)
    plot.updateParams({ separateBy: 'series' })
    plot.show('PanelLabel')
    expect(read().PanelLabel.labelColorType).toBe('primary')
    expect(isStackNormalized(read())).toBe(false)
    const { separateBy, container } = read()
    const saved = JSON.stringify({ separateBy, container })
    plot.updateParams({ separateBy: 'none' })
    expect(plot.getShownLayerNames()).toContain('PanelLabel')
    expect(isStackNormalized(read())).toBe(true)
    plot.updateParams(JSON.parse(saved))
    expect(read().separateBy).toBe('series')
    plot.destroy()
  })

  const layout = { width: 400, height: 300, top: 50, right: 20, bottom: 30, left: 40, rootWidth: 460, rootHeight: 380 }
  const panelPadding = { top: 38, right: 12, bottom: 25, left: 37 }
  const container = { columns: 2, rows: 2, columnGap: 60, rowGap: 42 }
  const rows = ['A', 'B', 'C'].map(series => [{ series } as ModelDatumGrid])
  it('keeps single panels, headings and both category directions aligned with fixed gaps', () => {
    const groups = groupPanels(rows, 'series', row => row[0].series)
    const { headings, slots, size } = cartesianPanels(groups, { ...layout, panelPadding }, container, 28)
    expect(size).toEqual({ width: 170, height: 115 })
    expect(headings.map(h => [h.title, h.x, h.y])).toEqual([['A', 125, 26], ['B', 355, 26], ['C', 125, 211]])
    expect(panelAxisPosition(315, 0, 400, slots)).toBeCloseTo(200)
    expect(panelAxisPosition(242.5, 1, 300, slots)).toBeCloseTo(150)
    expect(cartesianPanels(groups.slice(0, 1), { ...layout, panelPadding }, container, 28).headings).toHaveLength(1)
    expect(cartesianPanels([], { ...layout, panelPadding }, container, 28).headings).toEqual([])
  })
  it('adds one header and a larger row gap only when panel labels are shown', () => {
    const groups = groupPanels(rows, 'series', row => row[0].series)
    const auto = { ...container, columnGap: 'auto', rowGap: 'auto' } as const
    for (const header of [0, 28]) {
      const axes = { ...panelPadding, top: 10 + header }
      const { size, headings } = cartesianPanels(groups, { ...layout, panelPadding: axes }, auto, header)
      expect(size.width * 2).toBe(400 - 37 - 12 - 8)
      expect(size.height * 2).toBe(300 - 10 - 25 - header - (header ? 16 : 8))
      expect(headings.length).toBe(header ? 3 : 0)
      const fixed = cartesianPanels(groups, { ...layout, panelPadding: axes }, { ...auto, rowGap: 0 }, header)
      expect(fixed.size.height * 2).toBe(300 - header)
      expect(fixed.size.width).toBe(size.width)
    }
  })
  it('translates zoom offsets between panels and resizes without changing the visible domain', () => {
    const root = { x: 40, y: 50, width: 400, height: 300 }
    const groups = groupPanels(rows, 'series', row => row[0].series)
    const { slots } = cartesianPanels(groups, { ...layout, panelPadding }, container, 28)
    expect(panelAreas(root, slots)[1]).toEqual({ ...root, x: 270, width: 170, height: expect.closeTo(115, 9) })
    expect(rebaseZoomOffset(-80, 2, [40, 210], [270, 440])).toBe(-310)
    expect(rebaseZoomOffset(-310, 2, [270, 440], [40, 380])).toBe(-120)
  })
  it('uses the entire layout when merged even if grid settings are retained', () => {
    const groups = groupPanels(rows, 'none', row => row[0].series)
    const { slots, positions, size, headings } = cartesianPanels(groups, layout, container, 0)
    expect(slots).toHaveLength(1)
    expect(positions).toEqual(rows.map(() => slots[0]))
    expect(size).toEqual({ width: 400, height: 300 })
    expect(headings).toEqual([])
  })
})
