import { createHighlightMotion } from '../../../../../../shared/highlightMotion'
import { axisTitleRules, renderAxisTitle } from '../../../utils/axisTitle'
import { axisBottom, axisLeft, extent, scaleLinear, select } from 'd3'
import { combineLatest } from 'rxjs'
import { defineLayer, defineSVGLayer, prepareCanvasContext, validateObject } from '@orbcharts/core'
import type { LayerSetupProps } from '@orbcharts/core'
import type { ComputedDatumGrid as Datum } from '../../../types/ComputedData'
import type { Layout } from '../../../types/PluginParams'
import { LAYER_INDEX_OF_AXIS, LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import { bindCanvasHoverEvents, type CanvasHoverEventName } from '../../../utils/canvasHoverEvents'
import { measureTextWidth } from '../../../utils/commonUtils'
import { getColor, getDatumColor } from '../../../utils/orbchartsUtils'
import { DEFAULT_RACING_PLOT_RACING_AXES_PARAMS, DEFAULT_RACING_PLOT_RACING_LINE_PARAMS } from '../defaults'
import type { RacingPlotExtendContext as Context, RacingPlotPluginParams as Plugin, RacingPlotRacingAxesParams, RacingPlotRacingLineParams as Params } from '../types'

function scales(data: Datum[][], layout: Layout) {
  const [min, max] = extent(data.flat(), d => d.visible ? d.value ?? undefined : undefined)
  const low = Math.min(0, min ?? 0), high = Math.max(0, max ?? 0)
  const last = Math.max(1, (data[0]?.length ?? 0) - 1)
  return {
    x: scaleLinear([0, last], [layout.left, layout.left + layout.width]),
    y: scaleLinear([low, low === high ? low + 1 : high], [layout.top + layout.height, layout.top]).nice()
  }
}

export const RacingAxes = defineSVGLayer<Context, Plugin, RacingPlotRacingAxesParams>({
  name: 'RacingAxes', initShow: false, defaultParams: DEFAULT_RACING_PLOT_RACING_AXES_PARAMS, layerIndex: LAYER_INDEX_OF_AXIS,
  validator: p => {
    const result = validateObject(p, {
      xAxis: { toBeTypes: ['object'] }, yAxis: { toBeTypes: ['object'] },
      tickPadding: { toBe: 'non-negative number', test: n => Number.isFinite(n) && n >= 0 }
    })
    if (result.status === 'error') return result
    for (const axis of [p.xAxis, p.yAxis]) {
      if (axis !== undefined) {
        const result = validateObject(axis, axisTitleRules)
        if (result.status === 'error') return result
      }
    }
    return result
  },
  setup: ({ svgG, context, layerParams$ }) => {
    const root = select(svgG)
    const xTitle = root.append('g'), yTitle = root.append('g')
    const vertical = root.append('g')
    const horizontal = root.append('g')
    const sub = combineLatest([context.computedData$, context.layout$, context.theme$, layerParams$]).subscribe(([data, layout, theme, params]) => {
      const { x, y } = scales(data, layout)
      const labels = data[0] ?? []
      const stride = Math.max(1, Math.ceil(labels.length / Math.max(1, Math.floor(layout.width / 76))))
      const bottom = layout.top + layout.height
      const right = layout.left + layout.width
      horizontal.attr('transform', `translate(0,${bottom})`)
        .call(axisBottom(x).tickSizeOuter(0).tickSizeInner(6).tickPadding(params.tickPadding - 6)
          .tickValues(labels.map((_, i) => i).filter(i => i % stride === 0)).tickFormat(i => labels[Number(i)].category))
      vertical.attr('transform', `translate(${layout.left},0)`)
        .call(axisLeft(y).ticks(5).tickSizeInner(-layout.width).tickSizeOuter(0).tickPadding(params.tickPadding))
      root.selectAll('.domain').attr('stroke', getColor('primary', theme)).attr('shape-rendering', 'crispEdges')
      root.selectAll('.tick line').attr('stroke', getColor('secondary', theme)).attr('pointer-events', 'none')
      root.selectAll('.tick text').attr('font-size', theme.fontSize).attr('fill', getColor('primary', theme))
      const h = horizontal.node()!.getBBox()
      const v = vertical.node()!.getBBox()
      const outerGap = 6
      const ticks = {
        top: outerGap + Math.ceil(Math.max(0, layout.top - v.y)),
        right: outerGap + Math.ceil(Math.max(0, h.x + h.width - right)),
        left: outerGap + Math.ceil(Math.max(0, -v.x, layout.left - h.x)),
        bottom: outerGap + Math.ceil(Math.max(0, h.y + h.height, v.y + v.height - bottom))
      }
      const xPadding = renderAxisTitle(xTitle.node()!, params.xAxis, theme, layout, ticks, 'bottom')
      const yPadding = renderAxisTitle(yTitle.node()!, params.yAxis, theme, layout, xPadding, 'left')
      context.updateAxisRequiredPadding('RacingAxes', yPadding)
    })
    return () => { sub.unsubscribe(); xTitle.remove(); yTitle.remove(); horizontal.remove(); vertical.remove(); context.updateAxisRequiredPadding('RacingAxes', null) }
  }
})

interface Point { x: number; y: number; datum: Datum }

export const RacingLine = defineLayer<Context, Plugin, Params>({
  name: 'RacingLine', initShow: false, defaultParams: DEFAULT_RACING_PLOT_RACING_LINE_PARAMS, layerIndex: LAYER_INDEX_OF_GRAPHIC,
  validator: p => validateObject(p, {
    strokeWidth: { toBe: 'positive number', test: n => Number.isFinite(n) && n > 0 },
    pointVisible: { toBeTypes: ['boolean'] },
    pointOnlyShowHighlighted: { toBeTypes: ['boolean'] },
    pointRadius: { toBe: 'non-negative number', test: n => Number.isFinite(n) && n >= 0 },
    pointStrokeWidth: { toBe: 'non-negative number', test: n => Number.isFinite(n) && n >= 0 },
    pointFillColorType: { toBeOption: 'ColorType' },
    pointStrokeColorType: { toBeOption: 'ColorType' },
    labelVisible: { toBeTypes: ['boolean'] }
  }),
  setup: { svg: setup, canvas: setup }
})

function setup(props: LayerSetupProps<'svg' | 'canvas', Context, Plugin, Params>) {
  const { context } = props
  const svg = 'svgG' in props ? select(props.svgG).append('g') : null
  const canvas = 'canvas' in props ? props.canvas : null
  type Hit = Point & { key: string; radius: number }
  let hits: Hit[] = []
  function emit(eventName: CanvasHoverEventName, datum: Datum, event: MouseEvent) {
    context.eventTrigger$.next({ eventName, target: datum, pluginName: 'RacingPlot', layerName: 'RacingLine', event })
  }
  const hover = canvas && bindCanvasHoverEvents<Point>({ canvas,
    hitTest: (x, y) => hits.slice().reverse().find(p => Math.hypot(p.x - x, p.y - y) <= p.radius) ?? null,
    isSameTarget: (a, b) => a.datum.id === b.datum.id, emit: (name, p, e) => emit(name, p.datum, e)
  })
  let redraw = () => {}
  const motion = createHighlightMotion(() => redraw())
  let raf = 0
  const sub = combineLatest({
    data: context.computedData$, layout: context.layout$, frame: context.currentFrameIndex$,
    playing: context.playing$, params: props.layerParams$, size: context.size$, font: context.fontSizePx$,
    theme: context.theme$, plugin: props.pluginParams$, highlight: context.gridHighlight$
  }).subscribe(({ data, layout, frame, playing, params, size, font, theme, plugin, highlight }) => {
    cancelAnimationFrame(raf)
    const { x, y } = scales(data, layout)
    const active = new Set(highlight.map(d => d.series))
    motion.update([...active], plugin.styles)
    const labelOffset = params.pointVisible ? Math.max(6, params.pointRadius + params.pointStrokeWidth / 2 + 2) : 6
    let right = 0
    if (params.labelVisible) {
      for (const row of data) {
        for (const d of row) {
          if (d.visible && d.value != null) right = Math.max(right, measureTextWidth(d.series + ' ' + d.value.toFixed(1), font) + labelOffset + 2)
        }
      }
    }
    context.updateAxisRequiredPadding('RacingLine', { top: font, left: 0, bottom: font, right: Math.ceil(right) })
    const series = data.filter(row => row.some(d => d.visible && d.value != null))
    function draw() {
      cancelAnimationFrame(raf)
      const fraction = context.frameProgress()
      hits = []
      const lines = series.map(row => {
        let path = '', connected = false
        let tip: Point | undefined
        for (let i = 0; i <= frame && i < row.length; i++) {
          const d = row[i]
          if (!d.visible || d.value == null) { connected = false; tip = undefined; continue }
          tip = { x: x(i), y: y(d.value), datum: d }
          path += `${connected ? 'L' : 'M'}${tip.x},${tip.y}`
          hits.push({ ...tip, key: `history:${d.id}`, radius: 6 })
          connected = true
        }
        const next = row[frame + 1]
        let value = tip?.datum.value ?? 0
        if (tip && next?.visible && next.value != null && fraction > 0) {
          value += fraction * (next.value - value)
          tip = { ...tip, x: x(frame + fraction), y: y(value) }
          path += `L${tip.x},${tip.y}`
        }
        const datum = tip?.datum ?? row[0]
        const showPoint = !!tip && params.pointVisible && params.pointRadius > 0 &&
          (!params.pointOnlyShowHighlighted || active.has(datum.series))
        if (showPoint && tip) {
          hits.push({ ...tip, key: `tip:${datum.series}`, radius: Math.max(6, params.pointRadius + params.pointStrokeWidth / 2) })
        }
        return { id: row[0].series, path, tip, showPoint,
          fill: getDatumColor({ datum, colorType: params.pointFillColorType, theme }),
          stroke: getDatumColor({ datum, colorType: params.pointStrokeColorType, theme }),
          labelY: tip?.y ?? 0,
          label: row[0].series + ' ' + Number(value.toFixed(1)), color: row[0].color,
          opacity: motion.getOpacity(row[0].series) }
      })
      const labels = lines.filter(d => d.tip).sort((a, b) => a.labelY - b.labelY)
      const step = Math.min(font, layout.height / Math.max(1, labels.length))
      let lower = layout.top
      labels.forEach((d, i) => {
        d.labelY = Math.min(layout.top + layout.height - (labels.length - 1 - i) * step, Math.max(lower, d.labelY))
        lower = d.labelY + step
      })
      if (svg) {
        const groups = svg.selectAll<SVGGElement, typeof lines[number]>('g.series').data(lines, d => d.id)
          .join(enter => {
            const g = enter.append('g').attr('class', 'series')
            g.append('path').attr('fill', 'none')
            g.append('circle')
            g.append('text').attr('dominant-baseline', 'middle')
            return g
          }).attr('opacity', d => d.opacity)
        groups.select('path').attr('d', d => d.path).attr('stroke', d => d.color).attr('stroke-width', params.strokeWidth)
        groups.select('circle').attr('display', d => d.showPoint ? null : 'none').attr('r', params.pointRadius).attr('cx', d => d.tip?.x ?? 0)
          .attr('cy', d => d.tip?.y ?? 0).attr('fill', d => d.fill)
          .attr('stroke', d => d.stroke).attr('stroke-width', params.pointStrokeWidth)
        groups.select('text').attr('x', d => (d.tip?.x ?? 0) + labelOffset).attr('y', d => d.labelY)
          .attr('font-size', font).attr('fill', getColor('primary', theme)).text(d => params.labelVisible && d.tip ? d.label : '')
        svg.selectAll<SVGCircleElement, Hit>('circle.hit').data(hits, p => p.key).join('circle')
          .attr('class', 'hit').attr('r', p => p.radius).attr('fill', 'transparent').attr('cx', p => p.x).attr('cy', p => p.y)
          .on('mouseover mousemove mouseout click', (event: MouseEvent, p) => emit(event.type as CanvasHoverEventName, p.datum, event))
      } else if (canvas) {
        const ctx = prepareCanvasContext(canvas, size)
        if (ctx) for (const d of lines) {
          ctx.save()
          ctx.globalAlpha = d.opacity
          ctx.strokeStyle = ctx.fillStyle = d.color
          ctx.lineWidth = params.strokeWidth
          ctx.stroke(new Path2D(d.path))
          if (d.tip) {
            if (d.showPoint) {
              ctx.beginPath()
              ctx.arc(d.tip.x, d.tip.y, params.pointRadius, 0, 2 * Math.PI)
              if (d.fill !== 'none') {
                ctx.fillStyle = d.fill
                ctx.fill()
              }
              if (params.pointStrokeWidth > 0 && d.stroke !== 'none') {
                ctx.strokeStyle = d.stroke
                ctx.lineWidth = params.pointStrokeWidth
                ctx.stroke()
              }
            }
            if (params.labelVisible) {
              ctx.fillStyle = getColor('primary', theme)
              ctx.font = font + 'px sans-serif'
              ctx.textBaseline = 'middle'
              ctx.fillText(d.label, d.tip.x + labelOffset, d.labelY)
            }
          }
          ctx.restore()
        }
      }
      if (playing && frame < (data[0]?.length ?? 0) - 1) raf = requestAnimationFrame(draw)
    }
    redraw = draw
    draw()
  })
  return () => { motion.stop(); cancelAnimationFrame(raf); sub.unsubscribe(); svg?.remove(); hover?.destroy(); context.updateAxisRequiredPadding('RacingLine', null) }
}
