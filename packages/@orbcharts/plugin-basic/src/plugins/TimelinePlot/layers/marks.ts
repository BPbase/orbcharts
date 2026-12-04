import { validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_GRAPHIC, LAYER_INDEX_OF_GRAPHIC_COVER } from '../../../const/layerIndex'
import { isDimensionsParam } from '../../../utils/dimensions'
import { measureTextWidth } from '../../../utils/commonUtils'
import { timelineLayer } from '../graphics'
import { placeLabels } from '../layout'
import { DEFAULT_TIMELINE_TASK_BAR_PARAMS, DEFAULT_TIMELINE_MILESTONE_PARAMS } from '../defaults'

export const TaskBar = timelineLayer({
  name: 'TaskBar', defaultParams: DEFAULT_TIMELINE_TASK_BAR_PARAMS, initShow: true, layerIndex: LAYER_INDEX_OF_GRAPHIC,
  validator: p => validateObject(p, {
    intervalDimensions: { toBe: 'auto | [name or index, name or index]', test: v => isDimensionsParam(v, 2) }
  })
}, false, p => ({ interval: p?.intervalDimensions }), (data, bounds) =>
  data.bars.map(({ datum, start, end, row }) => ({
    datum, x: (bounds.x(start) + bounds.x(end)) / 2, y: bounds.y(row),
    width: Math.max(1, bounds.x(end) - bounds.x(start)), height: Math.min(bounds.rowHeight * 0.6, 36), opacity: 1
  })))

export const Milestone = timelineLayer({
  name: 'Milestone', defaultParams: DEFAULT_TIMELINE_MILESTONE_PARAMS, initShow: false, layerIndex: LAYER_INDEX_OF_GRAPHIC_COVER,
  validator: p => validateObject(p, {
    timeDimension: { toBe: 'name | index', test: v => typeof v === 'string' || (Number.isInteger(v) && v >= 0) },
    labelVisible: { toBeTypes: ['boolean'] }
  })
}, true, p => ({ point: p?.timeDimension }), (data, bounds, params, layout, fontSize) => {
  const diameter = Math.min(12, bounds.rowHeight * 0.45)
  const points = data.points.map(({ datum, start, row }) => ({
    datum, id: datum.id, text: datum.name || datum.category, x: bounds.x(start), y: bounds.y(row), row
  }))
  const labels = params.labelVisible && (bounds.rowHeight - diameter) / 2 >= fontSize + 4
    ? placeLabels(points.map(p => ({ ...p, width: measureTextWidth(p.text, fontSize) })), layout.left, layout.left + layout.width)
    : new Map<string, number>()
  return points.map(p => ({
    datum: p.datum, x: p.x, y: p.y, width: diameter, height: diameter, opacity: 1,
    label: labels.has(p.id) ? { text: p.text, x: labels.get(p.id)! } : undefined
  }))
})
