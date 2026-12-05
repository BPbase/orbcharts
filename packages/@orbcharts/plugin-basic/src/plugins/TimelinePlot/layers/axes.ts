import { select } from 'd3'
import { combineLatest, debounceTime, Subject, takeUntil } from 'rxjs'
import { defineSVGLayer, validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_AXIS, LAYER_INDEX_OF_AUX } from '../../../const/layerIndex'
import { renderReferenceLines } from '../../../baseLayers/BaseReferenceLine'
import { measureTextWidth } from '../../../utils/commonUtils'
import { createDateFormatter } from '../../../utils/format'
import { fontSizePxObservable } from '../../../utils/observables'
import { getColor } from '../../../utils/orbchartsUtils'
import { DEFAULT_TIMELINE_TIME_AXIS_PARAMS, DEFAULT_TIMELINE_REFERENCE_LINE_PARAMS } from '../defaults'
import { timelineBounds } from '../layout'
import type { TimelinePlotExtendContext as Context, TimelinePlotPluginParams as Plugin,
  TimelinePlotTimeAxisParams, TimelinePlotReferenceLineParams } from '../types'

export const TimeAxis = defineSVGLayer<Context, Plugin, TimelinePlotTimeAxisParams>({
  name: 'TimeAxis', defaultParams: DEFAULT_TIMELINE_TIME_AXIS_PARAMS, initShow: true, layerIndex: LAYER_INDEX_OF_AXIS,
  validator: p => validateObject(p, { dateFormat: { toBeTypes: ['string', 'object', 'Function'] } }),
  setup: ({ context, svgG, layerParams$ }) => {
    const destroy$ = new Subject<void>()
    const root = select(svgG).append('g').attr('pointer-events', 'none').attr('dominant-baseline', 'central')
    const time = root.append('g').attr('text-anchor', 'middle')
    const tasks = root.append('g').attr('text-anchor', 'end')
    combineLatest([context.timeline$, context.layout$, context.theme$, context.locale$, fontSizePxObservable(context.theme$), layerParams$])
      .pipe(debounceTime(0), takeUntil(destroy$)).subscribe(([data, layout, theme, locale, fontSize, p]) => {
        const bounds = timelineBounds(data, layout)
        const ticks = data.domain ? bounds.x.ticks(Math.max(2, Math.floor(layout.width / 85))) : []
        const stepMs = ticks.length > 1 ? Number(ticks[1]) - Number(ticks[0]) : Infinity
        const autoFormat: Intl.DateTimeFormatOptions = stepMs < 1000
          ? { hour: 'numeric', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3 }
          : stepMs < 60000 ? { hour: 'numeric', minute: '2-digit', second: '2-digit' }
          : stepMs < 86400000 ? { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }
          : { year: 'numeric', month: 'short', day: 'numeric' }
        const format = createDateFormatter(p.dateFormat === 'auto' ? autoFormat : p.dateFormat, locale)
        const labels = ticks.map(t => ({ x: bounds.x(t), label: format(t) }))
        let lastEnd = -Infinity
        const visible = labels.filter(t => {
          const half = measureTextWidth(t.label, fontSize) / 2
          if (t.x - half < lastEnd + 4) return false
          lastEnd = t.x + half
          return true
        })
        const categories = data.categories.map((label, row) => ({ label, y: bounds.y(row) }))
        const widest = categories.reduce((w, c) => Math.max(w, measureTextWidth(c.label, fontSize)), 0)
        const margin = labels.reduce((w, t) => Math.max(w, measureTextWidth(t.label, fontSize) / 2), 0)
        context.updateAxisRequiredPadding('TimeAxis', { left: Math.ceil(Math.max(widest + 8, margin)), right: Math.ceil(margin),
          top: 0, bottom: fontSize + 10 }, layout)
        root.attr('font-size', fontSize).attr('fill', getColor('primary', theme))
        time.selectAll('text').data(visible).join('text').attr('x', t => t.x)
          .attr('y', layout.top + layout.height + fontSize / 2 + 6).text(t => t.label)
        const step = Math.max(1, Math.ceil((fontSize + 2) / Math.max(1, bounds.rowHeight)))
        tasks.selectAll('text').data(categories.filter((_, i) => i % step === 0)).join('text')
          .attr('x', layout.left - 8).attr('y', c => c.y).text(c => c.label)
      })
    return () => { destroy$.next(); root.remove(); context.updateAxisRequiredPadding('TimeAxis', null) }
  }
})

export const ReferenceLine = defineSVGLayer<Context, Plugin, TimelinePlotReferenceLineParams>({
  name: 'ReferenceLine', defaultParams: DEFAULT_TIMELINE_REFERENCE_LINE_PARAMS, initShow: false, layerIndex: LAYER_INDEX_OF_AUX,
  validator: p => validateObject(p, {
    value: { toBe: 'today | epoch milliseconds', test: v => v === 'today' || (typeof v === 'number' && Number.isFinite(new Date(v).getTime())) },
    label: { toBeTypes: ['string'] }
  }),
  setup: ({ context, svgG, layerParams$ }) => {
    const destroy$ = new Subject<void>()
    const root = select(svgG).append('g').attr('pointer-events', 'none')
    combineLatest([context.timeline$, context.layout$, context.theme$, fontSizePxObservable(context.theme$), layerParams$])
      .pipe(debounceTime(0), takeUntil(destroy$)).subscribe(([data, layout, theme, fontSize, p]) => {
        const value = p.value === 'today' ? new Date().setHours(0, 0, 0, 0) : p.value
        const x = timelineBounds(data, layout).x(value)
        const lines = data.domain && value >= data.domain[0] && value <= data.domain[1]
          ? [{ key: 'time', x1: x, x2: x, y1: layout.top, y2: layout.top + layout.height }] : []
        renderReferenceLines(root.node()!, lines, { stroke: getColor('primary', theme), width: 1, dash: '4 3', label: p.label, fontSize })
      })
    return () => { destroy$.next(); root.remove() }
  }
})
