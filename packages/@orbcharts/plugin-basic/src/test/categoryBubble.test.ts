import { describe, expect, it } from 'vitest'
import { categoryBubbleMarks } from '../plugins/GridPlot/layers/CategoryBubble'
import { DEFAULT_GRID_PLOT_CATEGORY_BUBBLE_PARAMS as defaults } from '../plugins/GridPlot/defaults'
import type { Panel } from '../plugins/GridPlot/layers/specialGraphics'

const rows = [[null, 0, -4, 16].map((value, categoryIndex) => ({ value, categoryIndex, series: 'A' }))]
const panel = {
  rows, category: (i: number) => 20 * i, value: (n: number) => n, step: 20,
  visible: () => true, project: (x: number, y: number) => ({ x, y }), mirror: new Set()
} as unknown as Panel

describe('GridPlot CategoryBubble', () => {
  it('keeps missing cells hidden when measured zeros are enabled', () => {
    const values = (showZeroValue: boolean) => categoryBubbleMarks(panel, { ...defaults, showZeroValue }).map(m => m.datum.value)
    expect(values(false)).toEqual([-4, 16])
    expect(values(true)).toEqual([0, -4, 16])
  })

  it('uses visible magnitudes for size, signed values for position, and the selected scaling mode', () => {
    const area = categoryBubbleMarks(panel, defaults)[0]
    const linear = categoryBubbleMarks(panel, { ...defaults, sizeScaleType: 'radius' })[0]
    expect(area.width).toBe(10)
    expect(linear.width).toBe(7)
    const [zoomed, outside] = categoryBubbleMarks({ ...panel, visible: i => i === 2 }, defaults)
    // The offscreen datum keeps its projected target for the return trip. Its
    // magnitude must not inflate the radius scale of the remaining bubble.
    expect(outside.datum.categoryIndex).toBe(3)
    expect(outside.x + outside.width / 2).toBe(60)
    expect(outside.width).toBe(zoomed.width)
    expect(zoomed.width).toBe(16)
    expect(zoomed.y + zoomed.height / 2).toBe(-4)
  })
})
