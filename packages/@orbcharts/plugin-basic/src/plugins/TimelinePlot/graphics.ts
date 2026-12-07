import { createHighlightMotion } from '../../../../../shared/highlightMotion'
import { select } from 'd3'
import { combineLatest, debounceTime, map, Subject, takeUntil } from 'rxjs'
import { defineLayer, prepareCanvasContext } from '@orbcharts/core'
import type { DefineMultiRendererLayerConfig, LayerSetupProps, ModelDatumMultivariate } from '@orbcharts/core'
import { bindCanvasHoverEvents, type CanvasHoverEventName } from '../../utils/canvasHoverEvents'
import { createCanvasTransition } from '../../utils/canvasTransition'
import { getD3TransitionEase } from '../../utils/d3Utils'
import { fontSizePxObservable } from '../../utils/observables'
import { getColor } from '../../utils/orbchartsUtils'
import type { Layout } from '../../types/PluginParams'
import { timelineBounds, type TimelineDimensions, type TimelineData } from './layout'
import type { TimelinePlotExtendContext as Context, TimelinePlotPluginParams as Plugin } from './types'

export interface Mark {
  datum: ModelDatumMultivariate
  x: number
  y: number
  width: number
  height: number
  label?: { text: string, x: number }
  opacity: number
}
type Project<P> = (data: TimelineData, bounds: ReturnType<typeof timelineBounds>, params: P, layout: Layout, fontSize: number) => Mark[]

export function timelineLayer<P extends object>(
  config: Omit<DefineMultiRendererLayerConfig<Context, Plugin, P>, 'setup'>, round: boolean, dimensions: (p?: P) => Partial<TimelineDimensions>, project: Project<P>
) {
  function setup(props: LayerSetupProps<'svg' | 'canvas', Context, Plugin, P>) {
    const { context } = props
    const destroy$ = new Subject<void>()
    const svg = 'svgG' in props ? select(props.svgG).append('g') : undefined
    const canvas = 'canvas' in props ? props.canvas : undefined
    props.layerParams$.pipe(takeUntil(destroy$)).subscribe(p => context.updateDimensions(dimensions(p)))
    let fontSize = 12
    let textColor = ''
    let size = { width: 0, height: 0 }
    function emit(eventName: CanvasHoverEventName, m: Mark, event: MouseEvent) {
      context.eventTrigger$.next({ pluginName: 'TimelinePlot', layerName: config.name, eventName, target: m.datum, event })
    }
    const transition = createCanvasTransition<Mark>({
      key: m => m.datum.id,
      enter: m => ({ ...m, opacity: 0 }),
      interpolate: (a, b, t) => ({ ...b, x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y),
        width: a.width + t * (b.width - a.width), height: a.height + t * (b.height - a.height),
        opacity: a.opacity + t * (b.opacity - a.opacity) }),
      draw: marks => {
        if (svg) {
          const tag = round ? 'circle' : 'rect'
          const shapes = svg.selectAll<SVGGraphicsElement, Mark>(tag).data(marks, m => m.datum.id).join(tag)
            .attr('fill', m => m.datum.color).attr('opacity', m => m.opacity * highlight.getOpacity(m.datum.id)).style('cursor', 'pointer')
            .on('mouseover mouseout mousemove click', (e: MouseEvent, m) => emit(e.type as CanvasHoverEventName, m, e))
          svg.selectAll<SVGTextElement, Mark>('text').data(marks.filter(m => m.label), m => m.datum.id).join('text')
            .attr('x', m => m.label!.x).attr('y', m => m.y - m.height / 2 - 4)
            .attr('text-anchor', 'middle').attr('font-family', 'sans-serif').attr('font-size', fontSize)
            .attr('pointer-events', 'none').attr('fill', textColor).attr('opacity', m => m.opacity * highlight.getOpacity(m.datum.id)).text(m => m.label!.text)
          if (round) shapes.attr('cx', m => m.x).attr('cy', m => m.y).attr('r', m => m.width / 2)
          else shapes.attr('x', m => m.x - m.width / 2).attr('y', m => m.y - m.height / 2)
            .attr('width', m => m.width).attr('height', m => m.height)
        } else if (canvas) {
          const ctx = prepareCanvasContext(canvas, size)
          if (!ctx) return
          for (const m of marks) {
            ctx.fillStyle = m.datum.color
            ctx.globalAlpha = m.opacity * highlight.getOpacity(m.datum.id)
            if (round) {
              ctx.beginPath()
              ctx.arc(m.x, m.y, m.width / 2, 0, Math.PI * 2)
              ctx.fill()
            } else ctx.fillRect(m.x - m.width / 2, m.y - m.height / 2, m.width, m.height)
          }
          ctx.font = `${fontSize}px sans-serif`
          ctx.textAlign = 'center'
          ctx.fillStyle = textColor
          for (const m of marks) {
            if (!m.label) continue
            ctx.globalAlpha = m.opacity * highlight.getOpacity(m.datum.id)
            ctx.fillText(m.label.text, m.label.x, m.y - m.height / 2 - 4)
          }
          ctx.globalAlpha = 1
        }
      }
    })
    const highlight = createHighlightMotion(() => transition.redraw())
    combineLatest([context.highlight$, props.pluginParams$]).pipe(takeUntil(destroy$))
      .subscribe(([rows, params]) => highlight.update(rows.map(d => d.id), params.styles))
    const pointer = canvas && bindCanvasHoverEvents<Mark>({ canvas, emit, isSameTarget: (a, b) => a.datum.id === b.datum.id,
      hitTest: (x, y) => transition.getCurrent().findLast(m => round
        ? Math.hypot(x - m.x, y - m.y) <= m.width / 2
        : Math.abs(x - m.x) <= m.width / 2 && Math.abs(y - m.y) <= m.height / 2) })
    const marks$ = combineLatest([context.timeline$, context.graphicLayout$, props.layerParams$, fontSizePxObservable(context.theme$)]).pipe(
      map(([data, layout, params, px]) => project(data, timelineBounds(data, layout), params, layout, px).filter(m => m.width > 0 && m.height > 0)))
    combineLatest([marks$, props.pluginParams$, context.size$, context.theme$, fontSizePxObservable(context.theme$)]).pipe(debounceTime(0), takeUntil(destroy$))
      .subscribe(([marks, { styles }, nextSize, theme, px]) => {
        fontSize = px
        textColor = getColor('primary', theme)
        size = nextSize
        transition.update(marks, { duration: styles.transitionDuration, ease: getD3TransitionEase(styles.transitionEase) })
      })
    return () => {
      destroy$.next()
      highlight.stop()
      transition.stop()
      pointer?.destroy()
      context.updateDimensions(dimensions())
      svg?.remove()
    }
  }
  return defineLayer<Context, Plugin, P>({ ...config, setup: { svg: setup, canvas: setup } })
}
