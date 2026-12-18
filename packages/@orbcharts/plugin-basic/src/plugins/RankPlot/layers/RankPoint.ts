import { POINT_RADIUS_INCREASE, highlightStrokeWidth } from '../../../../../../shared/highlight'
import { createProjectionDuration } from '../../../utils/projectionDuration'
import { createHighlightValues } from '../../../../../../shared/highlightValues'
import { select } from 'd3'
import { combineLatest, debounceTime, Subject, takeUntil } from 'rxjs'
import { defineLayer, prepareCanvasContext, validateObject, type LayerSetupProps } from '@orbcharts/core'
import { LAYER_INDEX_OF_GRAPHIC_COVER } from '../../../const/layerIndex'
import { createCanvasTransition } from '../../../utils/canvasTransition'
import { bindCanvasHoverEvents, type CanvasHoverEventName } from '../../../utils/canvasHoverEvents'
import { getD3TransitionEase } from '../../../utils/d3Utils'
import { createUniID, getDatumColor } from '../../../utils/orbchartsUtils'
import { computeRankLineSeries, type RankLinePoint } from '../rankedLayout'
import { DEFAULT_RANK_PLOT_RANK_POINT_PARAMS } from '../defaults'
import type { RankPlotExtendContext, RankPlotPluginParams, RankPlotRankPointParams } from '../types'

interface Dot extends RankLinePoint {
  radius: number
  fill: string
  stroke: string
  strokeWidth: number
}

function setup(props: LayerSetupProps<'svg' | 'canvas', RankPlotExtendContext, RankPlotPluginParams, RankPlotRankPointParams>) {
  const { context } = props
  const destroy$ = new Subject<void>()
  const root = 'svgG' in props ? select(props.svgG).append('g') : null
  const canvas = 'canvas' in props ? props.canvas : null
  const clipId = createUniID('RankPlot', 'RankPoint', 'clip')
  const clipRect = root?.append('defs').append('clipPath').attr('id', clipId).append('rect')
  const group = root?.append('g').attr('clip-path', 'url(#' + clipId + ')')
  let size = { width: 0, height: 0 }
  let clip = { x: 0, y: 0, width: 0, height: 0 }
  function emit(eventName: CanvasHoverEventName, dot: Dot, event: MouseEvent) {
    context.eventTrigger$.next({ pluginName: 'RankPlot', layerName: 'RankPoint', target: dot.datum, eventName, event })
  }
  const transition = createCanvasTransition<Dot>({
    key: p => p.datum.id,
    enter: p => ({ ...p, radius: 0 }),
    interpolate: (a, b, t) => ({ ...b, x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y),
      radius: a.radius + t * (b.radius - a.radius) }),
    draw(points) {
      motion.beginFrame()
      if (group) {
        group.selectAll<SVGCircleElement, Dot>('circle').data(points, p => p.datum.id).join('circle')
          .attr('cx', p => p.x).attr('cy', p => p.y).attr('r', radius)
          .attr('fill', p => p.fill).attr('stroke', p => p.stroke).attr('stroke-width', width)
          .attr('pointer-events', 'none').attr('opacity', opacity)
        group.selectAll<SVGEllipseElement, Dot>('ellipse').data(points, p => p.datum.id).join('ellipse')
          .attr('cx', p => p.x).attr('cy', p => p.y).attr('rx', p => p.radius).attr('ry', p => p.radius)
          .attr('fill', p => p.fill === 'none' ? 'none' : 'transparent')
          .attr('stroke', p => p.stroke === 'none' ? 'none' : 'transparent')
          .attr('stroke-width', p => p.strokeWidth)
          .attr('opacity', p => opacity(p)).attr('pointer-events', p => opacity(p) ? 'auto' : 'none')
          .on('mouseover mousemove mouseout click', (e: MouseEvent, p) => emit(e.type as CanvasHoverEventName, p, e))
      } else if (canvas) {
        const ctx = prepareCanvasContext(canvas, size)
        if (!ctx) return
        ctx.save()
        ctx.beginPath()
        ctx.rect(clip.x, clip.y, clip.width, clip.height)
        ctx.clip()
        for (const p of points) {
          ctx.globalAlpha = opacity(p)
          ctx.beginPath()
          ctx.arc(p.x, p.y, radius(p), 0, 2 * Math.PI)
          if (p.fill !== 'none') { ctx.fillStyle = p.fill; ctx.fill() }
          if (p.stroke !== 'none' && p.strokeWidth > 0) {
            ctx.strokeStyle = p.stroke
            ctx.lineWidth = width(p)
            ctx.stroke()
          }
        }
        ctx.restore()
      }
    }
  })
  const motion = createHighlightValues(() => transition.redraw())
  let ids: ReadonlySet<string> = new Set()
  let directId: string | null = null
  const emphasis = (p: Dot) => motion.value('size:' + p.datum.id, Number(p.datum.id === directId))
  const radius = (p: Dot) => p.radius + POINT_RADIUS_INCREASE * emphasis(p)
  const width = (p: Dot) => highlightStrokeWidth(p.strokeWidth, emphasis(p))
  let onlyHighlighted = false
  let dimOpacity = 1
  const opacity = (p: Dot) => motion.value('alpha:' + p.datum.id, ids.has(p.datum.id) ? 1 : onlyHighlighted ? 0 : ids.size ? dimOpacity : 1)
  combineLatest([context.gridHighlightState$, props.pluginParams$, props.layerParams$]).pipe(takeUntil(destroy$))
    .subscribe(([state, plugin, params]) => {
      ids = state.ids
      directId = state.directId
      onlyHighlighted = params.onlyShowHighlighted
      dimOpacity = plugin.styles.unhighlightedOpacity
      motion.update(ids.size ? plugin.styles.highlightEnterDuration : plugin.styles.highlightLeaveDuration)
    })
  const events = canvas && bindCanvasHoverEvents<Dot>({ canvas, emit, isSameTarget: (a, b) => a.datum.id === b.datum.id,
    hitTest: (x, y) => {
      if (x < clip.x || y < clip.y || x > clip.x + clip.width || y > clip.y + clip.height) return
      return transition.getCurrent().findLast(p => {
        const distance = Math.hypot(x - p.x, y - p.y)
        return opacity(p) > 0 && ((p.fill !== 'none' && distance <= p.radius) ||
          (p.stroke !== 'none' && p.strokeWidth > 0 && Math.abs(distance - p.radius) <= p.strokeWidth / 2))
      })
    }
  })
  const projectionDuration = createProjectionDuration()
  combineLatest({
    rankedSeriesData: context.graphicRankedSeriesData$, rankMode: context.rankMode$, categoryRankMap: context.categoryRankMap$,
    scales: context.rankedScaleList$, rankingItemHeight: context.rankedItemHeight$, ordinalScale: context.ordinalScale$,
    plugin: props.pluginParams$, params: props.layerParams$, theme: context.theme$,
    layout: context.layout$, positions: context.gridContainerPosition$, extent: context.containerSize$, size: context.size$
  }).pipe(debounceTime(0), takeUntil(destroy$)).subscribe(s => {
    size = s.size
    clip = { x: s.layout.left + (s.positions[0]?.translate[0] ?? 0), y: s.layout.top + (s.positions[0]?.translate[1] ?? 0),
      width: s.extent.width, height: s.extent.height }
    clipRect?.attr('x', clip.x).attr('y', clip.y).attr('width', clip.width).attr('height', clip.height)
    const points = computeRankLineSeries({ ...s, rankingScale: s.scales[0], showZeroValue: s.params.showZeroValue })
      .flatMap(series => series.segments.flat()).map(p => ({
        ...p, x: clip.x + p.x, y: clip.y + p.y, radius: s.params.radius, strokeWidth: s.params.strokeWidth,
        fill: getDatumColor({ datum: p.datum, theme: s.theme, colorType: s.params.fillColorType }),
        stroke: getDatumColor({ datum: p.datum, theme: s.theme, colorType: s.params.strokeColorType }),
      }))
    transition.update(points, { duration: projectionDuration(s.plugin.styles, [...s.ordinalScale.domain(), ...s.ordinalScale.range(), s.extent.height]), ease: getD3TransitionEase(s.plugin.styles.transitionEase) })
  })
  return () => { destroy$.next(); motion.stop(); transition.stop(); events?.destroy(); root?.remove() }
}

export const RankPoint = defineLayer<RankPlotExtendContext, RankPlotPluginParams, RankPlotRankPointParams>({
  name: 'RankPoint', layerIndex: LAYER_INDEX_OF_GRAPHIC_COVER, initShow: false, defaultParams: DEFAULT_RANK_PLOT_RANK_POINT_PARAMS,
  validator: p => validateObject(p, {
    radius: { toBe: 'non-negative radius', test: n => Number.isFinite(n) && n >= 0 },
    fillColorType: { toBeOption: 'ColorType' }, strokeColorType: { toBeOption: 'ColorType' },
    strokeWidth: { toBe: 'non-negative width', test: n => Number.isFinite(n) && n >= 0 },
    onlyShowHighlighted: { toBeTypes: ['boolean'] }, showZeroValue: { toBeTypes: ['boolean'] }
  }),
  setup: { svg: setup, canvas: setup }
})
