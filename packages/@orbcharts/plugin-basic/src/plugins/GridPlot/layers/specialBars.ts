import { validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import { calcBarWidthByCategoryWidth, AUTO_BAR_GROUP_PADDING_MAX } from '../../../utils/barLayout'
import { getColor } from '../../../utils/orbchartsUtils'
import type { ComputedDatumGrid } from '../../../types/ComputedData'
import { DEFAULT_LOLLIPOP_PARAMS, DEFAULT_MARIMEKKO_PARAMS, DEFAULT_WATERFALL_BAR_PARAMS } from '../defaults'
import { mosaicCells, waterfallSteps } from '../specialLayout'
import type { GridPlotLollipopParams, GridPlotWaterfallBarParams, GridPlotMarimekkoParams } from '../types'
import { specialLayer, rectangle, type Panel, type Mark } from './specialGraphics'

const graphic = { initShow: false, layerIndex: LAYER_INDEX_OF_GRAPHIC }
const nonNegative = { toBe: '有限非負數', test: (v: number) => Number.isFinite(v) && v >= 0 }

function seriesSlot(panel: Panel) {
  return calcBarWidthByCategoryWidth({ categoryWidth: panel.step, barAmountOfGroup: panel.rows.length,
    barGroupPadding: 'auto', maxGroupPadding: AUTO_BAR_GROUP_PADDING_MAX.bar })
}

export const WaterfallBar = specialLayer<GridPlotWaterfallBarParams>({
  ...graphic, name: 'WaterfallBar', defaultParams: DEFAULT_WATERFALL_BAR_PARAMS,
  validator: p => validateObject(p, { subtotalCategories: {
    toBe: 'string[]', test: v => Array.isArray(v) && v.every(s => typeof s === 'string')
  } })
}, (panel, params) => {
  const subtotals = new Set(params.subtotalCategories)
  const marks: Mark[] = []
  const width = seriesSlot(panel)
  panel.rows.forEach((row, i) => {
    const steps = waterfallSteps(row, subtotals)
    row.forEach((datum, j) => {
      const step = steps[j]
      if (!step || !panel.visible(datum.categoryIndex)) return
      const left = panel.category(datum.categoryIndex) + (i - panel.rows.length / 2) * width
      const sign = panel.mirror.has(datum.series) ? -1 : 1
      const color = step.subtotal ? datum.color : getColor(step.end >= step.start ? 'positive' : 'negative', panel.theme)
      marks.push({ datum, part: 'bar', color, shape: 'rect', ...rectangle(
        panel.project(left, panel.value(step.start * sign)), panel.project(left + width, panel.value(step.end * sign))) })
    })
  })
  return marks
}, (context, p) => context.setWaterfallSubtotals(p?.subtotalCategories ?? null))

// 啞鈴兩半的線段各屬於自己的端點，兩種繪製器都能拾取正確的原始資料。
function sticks(panel: Panel, params: GridPlotLollipopParams, paired: boolean) {
  const lines: Mark[] = []
  const dots: Mark[] = []
  const rows = paired ? panel.rows.slice(0, 2) : panel.rows
  const slot = paired ? 0 : seriesSlot(panel)
  const signed = (d: ComputedDatumGrid) => panel.mirror.has(d.series) ? -d.value! : d.value!
  const endpoints = paired ? rows.map(row => new Map(row
    .filter(d => d.value != null && Number.isFinite(d.value))
    .map(d => [d.categoryIndex, d]))) : []
  rows.forEach((row, i) => {
    for (const datum of row) {
      if (datum.value == null || !Number.isFinite(datum.value) || !panel.visible(datum.categoryIndex)) continue
      const offset = slot * (i + 0.5 - rows.length / 2)
      const category = panel.category(datum.categoryIndex) + offset
      const value = signed(datum)
      const end = panel.project(category, panel.value(value))
      const other = endpoints[1 - i]?.get(datum.categoryIndex)
      if (!paired || other != null) {
        const base = other == null ? 0 : (value + signed(other)) / 2
        const start = panel.project(category, panel.value(base))
        const rect = rectangle(start, end)
        const horizontal = rect.width > rect.height
        const width = params.lineWidth
        lines.push({ datum, otherId: other?.id, part: 'stem', color: datum.color, shape: 'rect',
          x: rect.x - (horizontal ? 0 : width / 2), y: rect.y - (horizontal ? width / 2 : 0),
          width: horizontal ? rect.width : width, height: horizontal ? width : rect.height })
      }
      dots.push({ datum, part: 'dot', shape: 'circle', color: datum.color,
        x: end.x - params.radius, y: end.y - params.radius, width: params.radius * 2, height: params.radius * 2 })
    }
  })
  return [...lines, ...dots]
}
const stickConfig = {
  ...graphic, defaultParams: DEFAULT_LOLLIPOP_PARAMS,
  validator: (p: Partial<GridPlotLollipopParams>) => validateObject(p, { radius: nonNegative, lineWidth: nonNegative })
}
export const Lollipop = specialLayer<GridPlotLollipopParams>({ ...stickConfig, name: 'Lollipop' },
  (panel, params) => sticks(panel, params, false))
export const Dumbbell = specialLayer<GridPlotLollipopParams>({ ...stickConfig, name: 'Dumbbell' },
  (panel, params) => sticks(panel, params, true))

export const Marimekko = specialLayer<GridPlotMarimekkoParams>({
  ...graphic, name: 'Marimekko', defaultParams: DEFAULT_MARIMEKKO_PARAMS,
  validator: p => validateObject(p, { cellGap: nonNegative })
}, (panel, { cellGap }) => {
  const points: ComputedDatumGrid[] = panel.rows.flat().filter(d => panel.visible(d.categoryIndex))
  const x = (fraction: number) => (panel.reverse ? 1 - fraction : fraction) * panel.width
  return mosaicCells(points).map(({ datum, left, right, bottom, top }) => {
    const box = rectangle(panel.project(x(left), bottom * panel.height), panel.project(x(right), top * panel.height))
    return { datum, shape: 'rect', part: 'cell', color: datum.color, x: box.x + cellGap / 2, y: box.y + cellGap / 2,
      width: box.width - cellGap, height: box.height - cellGap }
  })
})
