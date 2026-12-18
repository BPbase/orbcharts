import { axisStyleRules, zeroLineRules } from '../../../utils/axis/validator'
import { farTitlePosition } from '../../../utils/axis/titleLayout'
import { axisPlacementObservable } from '../../../utils/axis/placement'
import { resolveVisibility } from '../../../utils/axis/resolveParams'
import { clearAxisLines, renderAxisLines } from '../../../utils/axis/renderLines'
import { createHighlightValues } from '../../../../../../shared/highlightValues'
import { hasHighlightMember, highlightStrokeWidth, POINT_RADIUS_INCREASE } from '../../../../../../shared/highlight'
import { positionedAxisTitleRules, renderAxisTitle } from '../../../utils/axisTitle'
import { axisBottom, axisLeft, extent, scaleLinear, select } from 'd3'
import { combineLatest, debounceTime } from 'rxjs'
import { defineLayer, defineSVGLayer, getExplicitLayerParams, prepareCanvasContext, validateObject } from '@orbcharts/core'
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
        const result = validateObject(axis, { ...positionedAxisTitleRules, ...axisStyleRules, ...(axis === p.yAxis ? zeroLineRules : {}) })
        if (result.status === 'error') return result
      }
    }
    return result
  },
  setup: ({ svgG, context, layerParams$ }) => {
    const root = select(svgG)
    const xTitle = root.append('g'), yTitle = root.append('g')
    const vertical = root.append('g').attr('class', 'y-axis')
    const horizontal = root.append('g').attr('class', 'x-axis')
    const placement$ = axisPlacementObservable(context.plugins$, context.axisOwner, 'RacingY')
    const sub = combineLatest([context.computedData$, context.layout$, context.theme$, layerParams$, placement$])
      .pipe(debounceTime(0)).subscribe(([data, layout, theme, params, placement]) => {
        const { width, height, left, top } = layout
        const { x, y } = scales(data, { ...layout, left: 0, top: 0 })
        const explicit = getExplicitLayerParams(params)
        const xStyle = { ...params.xAxis, ...resolveVisibility(params.xAxis, 'discrete'),
          tickPadding: explicit.xAxis?.tickPadding ?? params.tickPadding }
        const yStyle = { ...params.yAxis, ...resolveVisibility(params.yAxis, placement.roles[0]),
          tickPadding: explicit.yAxis?.tickPadding ?? params.tickPadding }
        const labels = data[0] ?? []
        const stride = Math.max(1, Math.ceil(labels.length / Math.max(1, Math.floor(width / 76))))
        horizontal.attr('transform', `translate(${left},${top + height})`)
          .call(axisBottom(x).offset(0).tickSize(0).tickPadding(xStyle.tickPadding)
            .tickValues(labels.map((_, i) => i).filter(i => i % stride === 0)).tickFormat(i => labels[Number(i)].category))
          .attr('color', getColor(xStyle.tickTextColorType, theme)).attr('font-size', theme.fontSize)
        vertical.attr('transform', `translate(${left},${top})`)
          .call(axisLeft(y).offset(0).ticks(5).tickSize(0).tickPadding(yStyle.tickPadding))
          .attr('color', getColor(yStyle.tickTextColorType, theme)).attr('font-size', theme.fontSize)
        const common = { width, height, theme, duration: 0, tickScale: 1 }
        renderAxisLines(horizontal.node()!, [horizontal.node()!], {
          ...common, style: xStyle, horizontal: true, bottom: true, scale: x
        })
        renderAxisLines(vertical.node()!, [vertical.node()!], {
          ...common, style: yStyle, horizontal: false, scale: y
        })
        const h = horizontal.node()!.getBBox()
        const v = vertical.node()!.getBBox()
        const outerGap = 6
        const ticks = {
          top: outerGap + Math.ceil(Math.max(0, -v.y)),
          right: outerGap + Math.ceil(Math.max(0, h.x + h.width - width)),
          left: outerGap + Math.ceil(Math.max(0, -v.x, -h.x)),
          bottom: outerGap + Math.ceil(Math.max(0, h.y + h.height, v.y + v.height - height))
        }
        const xPadding = renderAxisTitle(xTitle.node()!, params.xAxis, theme, layout, ticks, 'bottom', farTitlePosition('left'))
        const yPadding = renderAxisTitle(yTitle.node()!, params.yAxis, theme, layout, xPadding, 'left', farTitlePosition('bottom'))
        context.updateAxisRequiredPadding('RacingAxes', yPadding, layout)
      })
    return () => {
      sub.unsubscribe()
      clearAxisLines(horizontal.node()!)
      clearAxisLines(vertical.node()!)
      xTitle.remove()
      yTitle.remove()
      horizontal.remove()
      vertical.remove()
      context.updateAxisRequiredPadding('RacingAxes', null)
    }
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
  const motion = createHighlightValues(() => redraw())
  let previousIds: ReadonlySet<string> = new Set()
  let previousDirect: string | null = null
  let raf = 0
  const tipLabelOffset = (params: Params) => params.pointVisible
    ? Math.max(6, params.pointRadius + params.pointStrokeWidth / 2 + 2) : 6
  // Reserve the widest tip before releasing the first frame. Measuring on the
  // drawing stream would resize the plot immediately after playback starts.
  const measure = combineLatest({
    data: context.computedData$, params: props.layerParams$, font: context.fontSizePx$
  }).subscribe(({ data, params, font }) => {
    const labelOffset = tipLabelOffset(params)
    let right = 0
    if (params.labelVisible) {
      for (const row of data) {
        for (const d of row) {
          if (d.visible && d.value != null) right = Math.max(right, measureTextWidth(d.series + ' ' + d.value.toFixed(1), font) + labelOffset + 2)
        }
      }
    }
    context.updateAxisRequiredPadding('RacingLine', { top: font, left: 0, bottom: font, right: Math.ceil(right) })
  })
  const sub = combineLatest({
    data: context.computedData$, layout: context.graphicLayout$, frame: context.currentFrameIndex$,
    playing: context.playing$, params: props.layerParams$, size: context.size$, font: context.fontSizePx$,
    theme: context.theme$, plugin: props.pluginParams$, highlight: context.gridHighlightState$
  }).subscribe(({ data, layout, frame, playing, params, size, font, theme, plugin, highlight }) => {
    cancelAnimationFrame(raf)
    const { x, y } = scales(data, layout)
    const { ids, directId } = highlight
    const opacity = (id: string, selected: boolean) => motion.value('alpha:' + id,
      !ids.size || selected ? 1 : plugin.styles.unhighlightedOpacity)
    const labelOffset = tipLabelOffset(params)
    const series = data.map(row => {
      const segments: Datum[][] = []
      for (let i = 0; i < row.length && i <= frame; i++) {
        const d = row[i]
        if (!d.visible || d.value == null) continue
        if (!i || !row[i - 1].visible || row[i - 1].value == null) segments.push([])
        segments[segments.length - 1].push(d)
      }
      // The label and tip identify the series, even when a historical sample is hit.
      const selected = segments.some(segment => hasHighlightMember(segment, ids))
      return { row, segments, selected }
    }).filter(s => s.segments.length)
    function draw() {
      cancelAnimationFrame(raf)
      motion.beginFrame()
      const fraction = context.frameProgress()
      hits = []
      const lines = series.map(({ row, segments, selected: seriesSelected }) => {
        let tip: Point | undefined
        let value = 0
        const paths = segments.map(segment => {
          const id = segment[0].id
          const selected = hasHighlightMember(segment, ids)
          let path = ''
          for (const d of segment) {
            const point = { x: x(d.categoryIndex), y: y(d.value!), datum: d }
            path += `${path ? 'L' : 'M'}${point.x},${point.y}`
            hits.push({ ...point, key: `history:${d.id}`, radius: 6 })
            if (d === row[frame]) {
              tip = point
              value = d.value!
              const next = row[frame + 1]
              if (next?.visible && next.value != null && fraction > 0) {
                value += fraction * (next.value - value)
                tip = { ...point, x: x(frame + fraction), y: y(value) }
                path += `L${tip.x},${tip.y}`
              }
            }
          }
          return { id, path, opacity: opacity('path:' + id, selected),
            width: motion.value('width:' + id, highlightStrokeWidth(params.strokeWidth, Number(selected))) }
        })
        const datum = tip?.datum ?? row[0]
        const showPoint = !!tip && params.pointVisible && params.pointRadius > 0 &&
          (!params.pointOnlyShowHighlighted || seriesSelected)
        if (showPoint && tip) {
          hits.push({ ...tip, key: `tip:${datum.series}`, radius: Math.max(6, params.pointRadius + params.pointStrokeWidth / 2) })
        }
        const emphasis = motion.value('tip:' + datum.id, Number(datum.id === directId))
        return { id: row[0].series, paths, tip, showPoint,
          radius: params.pointRadius + POINT_RADIUS_INCREASE * emphasis,
          strokeWidth: highlightStrokeWidth(params.pointStrokeWidth, emphasis),
          fill: getDatumColor({ datum, colorType: params.pointFillColorType, theme }),
          stroke: getDatumColor({ datum, colorType: params.pointStrokeColorType, theme }),
          labelY: tip?.y ?? 0,
          label: row[0].series + ' ' + Number(value.toFixed(1)), color: row[0].color,
          opacity: opacity('tip:' + datum.series, seriesSelected) }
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
            g.append('g').attr('class', 'segments')
            g.append('circle')
            g.append('text').attr('dominant-baseline', 'middle')
            return g
          }).attr('pointer-events', 'none')
        groups.select('g.segments').each(function (line) {
          select(this).selectAll<SVGPathElement, typeof line.paths[number]>('path').data(line.paths, d => d.id)
            .join('path').attr('d', d => d.path).attr('stroke', line.color).attr('fill', 'none')
            .attr('stroke-width', d => d.width).attr('opacity', d => d.opacity)
        })
        groups.select('circle').attr('display', d => d.showPoint ? null : 'none').attr('r', d => d.radius).attr('opacity', d => d.opacity).attr('cx', d => d.tip?.x ?? 0)
          .attr('cy', d => d.tip?.y ?? 0).attr('fill', d => d.fill)
          .attr('stroke', d => d.stroke).attr('stroke-width', d => d.strokeWidth)
        groups.select('text').attr('opacity', d => d.opacity).attr('x', d => (d.tip?.x ?? 0) + labelOffset).attr('y', d => d.labelY)
          .attr('font-size', font).attr('fill', getColor('primary', theme)).text(d => params.labelVisible && d.tip ? d.label : '')
        svg.selectAll<SVGCircleElement, Hit>('circle.hit').data(hits, p => p.key).join('circle')
          .attr('class', 'hit').attr('r', p => p.radius).attr('fill', 'transparent').attr('cx', p => p.x).attr('cy', p => p.y)
          .on('mouseover mousemove mouseout click', (event: MouseEvent, p) => emit(event.type as CanvasHoverEventName, p.datum, event))
      } else if (canvas) {
        const ctx = prepareCanvasContext(canvas, size)
        if (ctx) for (const d of lines) {
          ctx.save()
          ctx.strokeStyle = ctx.fillStyle = d.color
          for (const path of d.paths) {
            ctx.globalAlpha = path.opacity
            ctx.lineWidth = path.width
            ctx.stroke(new Path2D(path.path))
          }
          ctx.globalAlpha = d.opacity
          if (d.tip) {
            if (d.showPoint) {
              ctx.beginPath()
              ctx.arc(d.tip.x, d.tip.y, d.radius, 0, 2 * Math.PI)
              if (d.fill !== 'none') {
                ctx.fillStyle = d.fill
                ctx.fill()
              }
              if (params.pointStrokeWidth > 0 && d.stroke !== 'none') {
                ctx.strokeStyle = d.stroke
                ctx.lineWidth = d.strokeWidth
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
    // Playback and layout updates must not restart an in-progress highlight.
    if (directId === previousDirect && ids.size === previousIds.size && [...ids].every(id => previousIds.has(id))) {
      draw()
    } else {
      previousIds = ids
      previousDirect = directId
      motion.update(ids.size ? plugin.styles.highlightEnterDuration : plugin.styles.highlightLeaveDuration)
    }
  })
  return () => { motion.stop(); cancelAnimationFrame(raf); measure.unsubscribe(); sub.unsubscribe(); svg?.remove(); hover?.destroy(); context.updateAxisRequiredPadding('RacingLine', null) }
}
