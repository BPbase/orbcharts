import { scaleLinear, scalePow } from 'd3'
import { validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import { DEFAULT_GRID_PLOT_CATEGORY_BUBBLE_PARAMS } from '../defaults'
import type { GridPlotCategoryBubbleParams } from '../types'
import { specialLayer, type Mark, type Panel } from './specialGraphics'

export const CategoryBubble = specialLayer<GridPlotCategoryBubbleParams>({
  name: 'CategoryBubble',
  initShow: false,
  layerIndex: LAYER_INDEX_OF_GRAPHIC,
  defaultParams: DEFAULT_GRID_PLOT_CATEGORY_BUBBLE_PARAMS,
  validator: p => validateObject(p, {
    sizeFactor: { toBe: 'non-negative number', test: n => Number.isFinite(n) && n >= 0 },
    sizeScaleType: { toBe: 'area | radius', test: s => s === 'area' || s === 'radius' },
    opacityRange: { toBe: '[number, number]', test: r => Array.isArray(r) && r.length === 2 && r.every(Number.isFinite) },
    showZeroValue: { toBeTypes: ['boolean'] }
  })
}, categoryBubbleMarks)

export function categoryBubbleMarks(panel: Panel, params: GridPlotCategoryBubbleParams): Mark[] {
  const rows = panel.rows.flat().filter(d => d.value != null && Number.isFinite(d.value))
  let min = 0
  let max = 0
  for (const datum of rows) {
    if (!panel.visible(datum.categoryIndex)) continue
    min = Math.min(min, datum.value!)
    max = Math.max(max, datum.value!)
  }
  const a = panel.project(0, 0)
  const b = panel.project(panel.step, 0)
  const maxRadius = Math.hypot(b.x - a.x, b.y - a.y) * params.sizeFactor / 2
  const radius = scalePow().exponent(params.sizeScaleType === 'area' ? 0.5 : 1)
    .domain([0, Math.max(-min, max, 1)]).range([2, maxRadius]).clamp(true)
  const opacity = scaleLinear().domain([min, max]).range(params.opacityRange).clamp(true)
  const marks: Mark[] = []
  // Keep the projected positions beyond the viewport so zooming back out can
  // interpolate each bubble from the last frame, including one still in flight.
  for (const datum of rows) {
    const value = datum.value!
    if (!params.showZeroValue && value === 0) continue
    const r = radius(Math.abs(value))
    const center = panel.project(panel.category(datum.categoryIndex), panel.value(panel.mirror.has(datum.series) ? -value : value))
    marks.push({ datum, part: 'bubble', shape: 'circle', color: datum.color, opacity: opacity(value),
      x: center.x - r, y: center.y - r, width: 2 * r, height: 2 * r })
  }
  return marks
}
