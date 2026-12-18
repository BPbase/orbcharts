import { createHighlightMotion } from '../../../../../shared/highlightMotion'
import * as d3 from 'd3'
import { combineLatest, debounceTime, map, Subject, takeUntil } from 'rxjs'
import { defineLayer, prepareCanvasContext } from '@orbcharts/core'
import type { DefineMultiRendererLayerConfig, LayerSetupProps, Theme } from '@orbcharts/core'
import type { PartitionPlotExtendContext as Context, PartitionPlotPluginParams as Plugin } from './types'
import type { ComputedDatumSeries } from '../../types/ComputedData'
import type { ContainerPosition } from '../../types/PluginParams'
import { bindCanvasHoverEvents, type CanvasHoverEventName } from '../../utils/canvasHoverEvents'
import { createCanvasTransition } from '../../utils/canvasTransition'
import { getD3TransitionEase } from '../../utils/d3Utils'

export interface Mark {
  key: string
  datum: ComputedDatumSeries | null
  path: string
  color: string
  x: number
  y: number
  scale?: number
  angle?: number
  passive?: boolean
  label?: string
  labelColor?: string
  fontSize?: number
}

interface FrameMark extends Mark {
  opacity: number
  hitPath: Path2D
}

export interface Panel<P> {
  data: ComputedDatumSeries[]
  visibleTotal: number
  box: ContainerPosition
  params: P
  locale: string
  theme: Theme
  fontSize: number
}

// 兩種 renderer 共用圖形、動畫、命中資料與標籤位置。
export function partitionLayer<P extends object>(
  config: Omit<DefineMultiRendererLayerConfig<Context, Plugin, P>, 'setup'>,
  marks: (panel: Panel<P>) => Mark[]
) {
  function setup(props: LayerSetupProps<'svg' | 'canvas', Context, Plugin, P>) {
    const { context } = props
    const svg = 'svgG' in props ? d3.select(props.svgG).append('g') : null
    const canvas = 'canvas' in props ? props.canvas : null
    const destroy$ = new Subject<void>()
    let size = { width: 0, height: 0 }
    function emit(eventName: CanvasHoverEventName, mark: Mark, event: MouseEvent) {
      if (mark.passive || !mark.datum) return
      context.eventTrigger$.next({ eventName, pluginName: 'PartitionPlot', layerName: config.name, target: mark.datum, event })
    }
    const transition = createCanvasTransition<FrameMark>({
      key: m => m.key,
      enter: m => ({ ...m, opacity: 0 }),
      interpolate: (a, b, t) => ({
        ...b, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t,
        angle: (a.angle ?? 0) + ((b.angle ?? 0) - (a.angle ?? 0)) * t,
        opacity: a.opacity + (b.opacity - a.opacity) * t
      }),
      draw(items) {
        if (svg) {
          const groups = svg.selectAll<SVGGElement, FrameMark>('g').data(items, m => m.key)
            .join(enter => {
              const g = enter.append('g')
              g.append('path')
              g.append('text').attr('text-anchor', 'middle').attr('dominant-baseline', 'central')
                .attr('font-family', 'sans-serif').style('pointer-events', 'none')
              return g
            }).attr('transform', m => `translate(${m.x},${m.y}) rotate(${m.angle ?? 0})`)
            .attr('opacity', m => m.passive || !m.datum ? m.opacity : highlight.getOpacity(m.datum.id, m.opacity)).style('pointer-events', m => m.passive ? 'none' : 'auto')
          groups.select('path').attr('d', m => m.path).attr('fill', m => m.color)
            .attr('transform', m => `scale(${m.scale ?? 1})`)
          groups.select('text').text(m => m.label ?? '').attr('fill', m => m.labelColor ?? m.color)
            .attr('font-size', m => m.fontSize ?? 12)
          groups.on('mouseover mousemove mouseout click', (event: MouseEvent, m) => emit(event.type as CanvasHoverEventName, m, event))
        } else if (canvas) {
          const ctx = prepareCanvasContext(canvas, size)
          if (!ctx) return
          for (const m of items) {
            ctx.save()
            ctx.translate(m.x, m.y)
            ctx.rotate((m.angle ?? 0) * Math.PI / 180)
            ctx.globalAlpha = m.passive || !m.datum ? m.opacity : highlight.getOpacity(m.datum.id, m.opacity)
            ctx.fillStyle = m.color
            ctx.save()
            ctx.scale(m.scale ?? 1, m.scale ?? 1)
            if (m.color !== 'none') ctx.fill(m.hitPath)
            ctx.restore()
            if (m.label) {
              ctx.textAlign = 'center'
              ctx.textBaseline = 'middle'
              ctx.font = `${m.fontSize ?? 12}px sans-serif`
              ctx.fillStyle = m.labelColor ?? m.color
              ctx.fillText(m.label, 0, 0)
            }
            ctx.restore()
          }
        }
      }
    })
    const highlight = createHighlightMotion(() => transition.redraw())
    combineLatest([context.seriesHighlight$, props.pluginParams$]).pipe(takeUntil(destroy$))
      .subscribe(([rows, params]) => highlight.update(rows.map(d => d.id), params.styles))
    const events = canvas && bindCanvasHoverEvents({
      canvas, emit, isSameTarget: (a, b) => a.key === b.key,
      hitTest(x, y) {
        const ctx = canvas.getContext('2d')
        if (!ctx) return null
        ctx.save()
        ctx.resetTransform()
        const hit = transition.getCurrent().findLast(m => {
          if (m.passive || m.color === 'none') return false
          const angle = (m.angle ?? 0) * Math.PI / 180
          const dx = (x - m.x) / (m.scale ?? 1), dy = (y - m.y) / (m.scale ?? 1)
          return ctx.isPointInPath(m.hitPath, dx * Math.cos(angle) + dy * Math.sin(angle), dy * Math.cos(angle) - dx * Math.sin(angle))
        })
        ctx.restore()
        return hit
      }
    })
    combineLatest({
      grouped: context.visibleComputedSortedData$.pipe(map(panels => ({
        panels,
        visibleTotal: d3.sum(panels, rows => d3.sum(rows, d => Math.max(0, d.value ?? 0)))
      }))),
      boxes: context.seriesContainerPosition$,
      layout: context.layout$, size: context.size$,
      params: props.layerParams$, plugin: props.pluginParams$, locale: context.locale$,
      theme: context.theme$, fontSize: context.fontSizePx$
    }).pipe(debounceTime(0), takeUntil(destroy$)).subscribe(state => {
      size = state.size
      const { panels, visibleTotal } = state.grouped
      const items = panels.flatMap((data, i) => {
        const box = state.boxes[i]
        if (!box || box.width <= 0 || box.height <= 0) return []
        return marks({ ...state, data, box, visibleTotal }).map(m => ({
          ...m, key: i + '/' + m.key, x: state.layout.left + box.centerX + m.x,
          y: state.layout.top + box.centerY + m.y, hitPath: new Path2D(m.path),
          opacity: 1
        }))
      })
      transition.update(items, { duration: state.plugin.styles.transitionDuration, ease: getD3TransitionEase(state.plugin.styles.transitionEase) })
    })
    return () => {
      destroy$.next()
      highlight.stop()
      transition.stop()
      events?.destroy()
      svg?.remove()
    }
  }
  return defineLayer<Context, Plugin, P>({ ...config, setup: { svg: setup, canvas: setup } })
}
