import { createHighlightMotion } from '../../../../../shared/highlightMotion'
import { select } from 'd3'
import { combineLatest, debounceTime, map, Subject, takeUntil } from 'rxjs'
import { defineLayer, prepareCanvasContext } from '@orbcharts/core'
import type { DefineMultiRendererLayerConfig, LayerSetupProps } from '@orbcharts/core'
import { bindCanvasHoverEvents, type CanvasHoverEventName } from '../../utils/canvasHoverEvents'
import { createCanvasTransition } from '../../utils/canvasTransition'
import { getD3TransitionEase } from '../../utils/d3Utils'
import { matrixBounds, type MatrixCell, type MatrixLayout } from './layout'
import type { MatrixPlotExtendContext as Context, MatrixPlotPluginParams as Plugin } from './types'

export interface Mark {
  datum: MatrixCell['datum']
  x: number
  y: number
  width: number
  height: number
  opacity: number
}
type Project<P> = (data: MatrixLayout, bounds: ReturnType<typeof matrixBounds>, params: P) => Mark[]

export function matrixLayer<P extends object>(
  config: Omit<DefineMultiRendererLayerConfig<Context, Plugin, P>, 'setup'>, round: boolean, project: Project<P>
) {
  function setup(props: LayerSetupProps<'svg' | 'canvas', Context, Plugin, P>) {
    const { context } = props
    const destroy$ = new Subject<void>()
    const svg = 'svgG' in props ? select(props.svgG).append('g') : undefined
    const canvas = 'canvas' in props ? props.canvas : undefined
    let size = { width: 0, height: 0 }
    function emit(eventName: CanvasHoverEventName, m: Mark, event: MouseEvent) {
      context.eventTrigger$.next({ pluginName: 'MatrixPlot', layerName: config.name, eventName, target: m.datum, event })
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
    const marks$ = combineLatest([context.matrix$, context.graphicLayout$, props.layerParams$]).pipe(
      map(([data, layout, params]) => project(data, matrixBounds(data, layout), params).filter(m => m.width > 0 && m.height > 0)))
    combineLatest([marks$, props.pluginParams$, context.size$]).pipe(debounceTime(0), takeUntil(destroy$))
      .subscribe(([marks, { styles }, nextSize]) => {
        size = nextSize
        transition.update(marks, { duration: styles.transitionDuration, ease: getD3TransitionEase(styles.transitionEase) })
      })
    return () => {
      destroy$.next()
      highlight.stop()
      transition.stop()
      pointer?.destroy()
      svg?.remove()
    }
  }
  return defineLayer<Context, Plugin, P>({ ...config, setup: { svg: setup, canvas: setup } })
}
