import { describe, expect, it } from 'vitest'
import { validateObject } from '@orbcharts/core'
import { GridPlot } from '../plugins/GridPlot/GridPlot'
import type { GridPlotAllLayerParams } from '../plugins/GridPlot/types'
import { defaultPositionedAxisTitle as defaults, positionedAxisTitleRules } from '../utils/axisTitle'
import { farTitlePosition, gridTitleOffset, placeAxisTitle, resolveAxisTitle, rotatedTitleBounds } from '../utils/axis/titleLayout'

describe('GridPlot axis titles', () => {
  it('keeps each axis setting independent and reads back auto after a reset', () => {
    const plot = new GridPlot({ CategoryAxis: {}, ValueAxis: {}, StackedValueAxis: {} })
    const read = () => plot.getParams() as GridPlotAllLayerParams
    for (const axis of [read().CategoryAxis, read().ValueAxis, read().StackedValueAxis]) {
      expect(axis).toMatchObject(defaults)
    }
    plot.updateParams({ ValueAxis: { titlePosition: 'center', titleRotate: 0, titlePadding: 0 } })
    expect(read().ValueAxis).toMatchObject({ titlePosition: 'center', titleRotate: 0, titlePadding: 0 })
    expect(read().StackedValueAxis).toMatchObject(defaults)
    plot.updateParams({ ValueAxis: { titleRotate: 'auto' } })
    expect(read().ValueAxis).toMatchObject({ titlePosition: 'center', titleRotate: 'auto' })
    plot.destroy()
  })

  it('validates all four properties without coercion', () => {
    for (const params of [{ titlePosition: 'middle' }, { titleTextAnchor: 'center' }, { titleRotate: Infinity },
      { titleRotate: '90' }, { titlePadding: -1 }, { titlePadding: NaN }]) {
      expect(validateObject(params, positionedAxisTitleRules).status).toBe('error')
    }
    expect(validateObject({ ...defaults, titlePadding: 0, titleRotate: -30 }, positionedAxisTitleRules).status).toBe('success')
  })

  it('chooses the end farthest from the partner, unless explicitly positioned', () => {
    for (const [side, partner, position, anchor] of [
      ['left', 'top', 'end', 'start'], ['right', 'bottom', 'start', 'start'],
      ['bottom', 'left', 'end', 'end'], ['top', 'right', 'start', 'start']
    ] as const) {
      const auto = farTitlePosition(partner)
      expect(resolveAxisTitle(defaults, side, auto)).toMatchObject({ position, anchor, rotate: 0 })
      for (const titlePosition of ['start', 'center', 'end'] as const) {
        expect(resolveAxisTitle({ ...defaults, titlePosition }, side, auto).position).toBe(titlePosition)
      }
    }
  })

  it('uses physical ends and points right at the top of either vertical axis', () => {
    for (const side of ['left', 'right'] as const) {
      expect(resolveAxisTitle(defaults, side, 'start')).toMatchObject({ position: 'start', anchor: 'start', rotate: 0 })
      expect(resolveAxisTitle(defaults, side, 'center')).toMatchObject({ anchor: 'middle', rotate: side === 'left' ? -90 : 90 })
    }
    for (const side of ['top', 'bottom'] as const) {
      expect(resolveAxisTitle(defaults, side, 'end')).toMatchObject({ position: 'end', anchor: 'end', rotate: 0 })
      expect(resolveAxisTitle({ ...defaults, titlePosition: 'start' }, side, 'end')).toMatchObject({ anchor: 'start' })
    }
    expect(resolveAxisTitle({ ...defaults, titlePosition: 'center', titleRotate: 0, titleTextAnchor: 'end' }, 'left', 'start'))
      .toMatchObject({ position: 'center', rotate: 0, anchor: 'end' })
  })

  it('measures rotated bounds about the chosen anchor', () => {
    const bounds = rotatedTitleBounds({ x: -80, y: -12, width: 80, height: 16 }, -90)
    expect(bounds.left).toBeCloseTo(-12)
    expect(bounds.right).toBeCloseTo(4)
    expect(bounds.top).toBeCloseTo(0)
    expect(bounds.bottom).toBeCloseTo(80)
    const tilted = rotatedTitleBounds({ x: 0, y: 0, width: 20, height: 10 }, 45)
    expect(tilted.left).toBeCloseTo(-5 * Math.SQRT2)
    expect(tilted.bottom).toBeCloseTo(15 * Math.SQRT2)
  })

  it('adds the gap once beyond visible ticks and applies offset after rotation', () => {
    const ticks = { left: 42, top: 9, bottom: 36, right: 4 }
    const box = { x: -40, y: -12, width: 80, height: 16 }
    // The title gap changes the depth of the row, never its right edge.
    const end = resolveAxisTitle(defaults, 'bottom', 'end')
    expect(placeAxisTitle(end, box, 300, 120, ticks, [0, 0])).toEqual({ x: 300, y: 176 })
    expect(placeAxisTitle({ ...end, padding: 18 }, box, 300, 120, ticks, [0, 0])).toEqual({ x: 300, y: 186 })
    expect(placeAxisTitle(resolveAxisTitle(defaults, 'top', 'start'), box, 300, 120, ticks, [0, 0]))
      .toEqual({ x: 0, y: -9 - 8 - 4 })
    const left = resolveAxisTitle(defaults, 'left', 'center')
    expect(placeAxisTitle(left, box, 300, 120, ticks, [3, 5]).x).toBeCloseTo(-42 - 8 - 4 + 3)
    expect(placeAxisTitle(left, box, 300, 120, ticks, [3, 5]).y).toBe(65)
    expect(placeAxisTitle(resolveAxisTitle(defaults, 'bottom', 'center'), box, 300, 120, ticks, [0, 0]))
      .toEqual({ x: 150, y: 120 + 36 + 8 + 12 })
  })

  it('preserves pre-migration offset deltas measured for every direction and opposite', () => {
    for (const [side, primary, secondary, category, value, opposite] of [
      ['bottom', 'left', 'right', [7, 5], [7, -5], [-7, -5]],
      ['top', 'left', 'right', [7, -5], [7, 5], [-7, 5]],
      ['left', 'top', 'bottom', [-7, 0], [-7, -5], [-7, 5]],
      ['right', 'top', 'bottom', [7, 0], [7, -5], [7, 5]]
    ] as const) {
      expect(gridTitleOffset('category', side, primary, [7, 5])).toEqual(category)
      expect(gridTitleOffset('value', side, primary, [7, 5])).toEqual(value)
      expect(gridTitleOffset('value', side, secondary, [7, 5])).toEqual(opposite)
    }
  })
})
