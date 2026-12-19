import { axisStyleRules, legacyAxisRules } from '../../../utils/axis/validator'
import { positionedAxisTitleRules, renderAxisTitle } from '../../../utils/axisTitle'
import { resolveAxisStyle } from '../../../utils/axis/resolveParams'
import { clearAxisLines, renderPositionedTicks } from '../../../utils/axis/renderLines'
import { continuousTimeTicks, TIME_UNITS } from '../../../utils/timeTicks'
import { AUTO_ROTATE_CANDIDATES, tickLabelFootprint } from '../../../utils/autoTicks'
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
  validator: p => validateObject(p, { dateFormat: { toBeTypes: ['string', 'object', 'Function'] },
    tickFormat: { toBeTypes: ['string', 'object', 'Function'] }, ticks: {
      toBe: 'auto | all | count | { every, step? }', test: v => v === 'auto' || v === 'all' || Number.isSafeInteger(v) && v >= 0 ||
        v && TIME_UNITS.includes(v.every) && (v.step === undefined || Number.isSafeInteger(v.step) && v.step > 0)
    },
    ...positionedAxisTitleRules, ...axisStyleRules, ...legacyAxisRules,
    tickPadding: { toBe: 'non-negative number', test: v => Number.isFinite(v) && v >= 0 },
    tickTextRotate: { toBe: 'auto | number', test: v => v === 'auto' || Number.isFinite(v) },
  }),
  setup: ({ context, svgG, layerParams$ }) => {
    const destroy$ = new Subject<void>()
    const root = select(svgG).append('g').attr('pointer-events', 'none').attr('dominant-baseline', 'central')
    const grid = root.append('g').attr('class', 'time-axis')
    const time = root.append('g').attr('text-anchor', 'middle')
    const tasks = root.append('g').attr('text-anchor', 'end')
    combineLatest([context.timeline$, context.layout$, context.theme$, context.locale$, fontSizePxObservable(context.theme$), layerParams$])
      .pipe(debounceTime(0), takeUntil(destroy$)).subscribe(([data, layout, theme, locale, fontSize, p]) => {
        const bounds = timelineBounds(data, layout)
        const spec = p.tickFormat === 'auto' ? p.dateFormat : p.tickFormat
        let labels: { x: number, label: string }[] = []
        if (p.ticks === 'auto') {
          const ticks = data.domain ? bounds.x.ticks(Math.max(2, Math.floor(layout.width / 85))) : []
          const stepMs = ticks.length > 1 ? Number(ticks[1]) - Number(ticks[0]) : Infinity
          const autoFormat: Intl.DateTimeFormatOptions = stepMs < 1000
            ? { hour: 'numeric', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3 }
            : stepMs < 60000 ? { hour: 'numeric', minute: '2-digit', second: '2-digit' }
            : stepMs < 86400000 ? { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }
            : { year: 'numeric', month: 'short', day: 'numeric' }
          const format = createDateFormatter(spec === 'auto' ? autoFormat : spec, locale)
          labels = ticks.map(t => ({ x: bounds.x(t), label: format(t) }))
        } else if (data.domain) {
          const samples = [...data.bars, ...data.points, ...data.bubbles].flatMap(e => [e.start, e.end])
          const result = continuousTimeTicks(samples, data.domain, p.ticks, layout.width, spec, locale)
          labels = result.values.map((v, i) => ({ x: bounds.x(v), label: result.labels[i] }))
        }
        const texts = labels.map(t => t.label)
        const footprint = (texts: string[], rotate: number, isVerticalAxis = false) =>
          tickLabelFootprint({ texts, rotate, isVerticalAxis, fontSizePx: fontSize })
        const angle = p.tickTextRotate !== 'auto' ? p.tickTextRotate : p.ticks === 'auto' ? 0 :
          AUTO_ROTATE_CANDIDATES.find(a => labels.every((t, i) => !i ||
            t.x - labels[i - 1].x >= (footprint([texts[i]], a) + footprint([texts[i - 1]], a)) / 2 + 4)) ?? -90
        const height = Math.max(fontSize, footprint(texts, angle, true))
        const y = layout.top + layout.height
        const style = resolveAxisStyle(p, 'time')
        const textY = y + p.tickPadding
        const centerY = textY + height / 2
        let lastEnd = -Infinity
        const visible = labels.filter(t => {
          if (p.ticks !== 'auto') return true
          const half = footprint([t.label], angle) / 2
          if (t.x - half < lastEnd + 4) return false
          lastEnd = t.x + half
          return true
        })
        const categories = data.categories.map((label, row) => ({ label, y: bounds.y(row) }))
        const widest = categories.reduce((w, c) => Math.max(w, measureTextWidth(c.label, fontSize)), 0)
        const margin = style.tickTextVisible ? footprint(texts, angle) / 2 : 0
        const depth = Math.max(style.tickTextVisible && visible.length ? p.tickPadding + height : 0,
          style.tickVisible && visible.length ? style.tickSize : 0)
        root.attr('font-size', fontSize).attr('fill', getColor(p.tickTextColorType, theme))
        grid.attr('transform', `translate(${layout.left},${y})`)
        renderPositionedTicks(grid.node()!, visible.map(t => t.x - layout.left), {
          style: data.domain ? style : { ...style, axisLineVisible: false }, theme,
          horizontal: true, width: layout.width, height: layout.height
        })
        time.selectAll('text').data(style.tickTextVisible ? visible : []).join('text').attr('x', t => t.x)
          .attr('y', textY).attr('transform', t => angle ? `rotate(${angle},${t.x},${centerY})` : null)
          .each(function (tick) {
            const lines = tick.label.split('\n')
            select(this).selectAll('tspan').data(lines).join('tspan').attr('x', tick.x)
              .attr('y', (_, i) => centerY + (i - (lines.length - 1) / 2) * fontSize).text(line => line)
          })
        const ticks = { left: Math.ceil(Math.max(widest + 8, margin)), right: Math.ceil(margin),
          top: 0, bottom: Math.ceil(depth) }
        context.updateAxisRequiredPadding('TimeAxis', renderAxisTitle(root.node()!,
          data.domain ? p : { ...p, title: '' }, theme, layout, ticks, 'bottom'), layout)
        const step = Math.max(1, Math.ceil((fontSize + 2) / Math.max(1, bounds.rowHeight)))
        tasks.selectAll('text').data(categories.filter((_, i) => i % step === 0)).join('text')
          .attr('x', layout.left - 8).attr('y', c => c.y).text(c => c.label)
      })
    return () => { destroy$.next(); clearAxisLines(grid.node()!); root.remove(); context.updateAxisRequiredPadding('TimeAxis', null) }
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
