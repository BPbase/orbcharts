import { AREA_OPACITY_FACTOR, POINT_RADIUS_INCREASE, hasHighlightMember } from '../../../../../shared/highlight'
import { createHighlightMotion } from '../../../../../shared/highlightMotion'
import { path, scaleLinear, select } from 'd3'
import { combineLatest, debounceTime, map, shareReplay, Subject, takeUntil } from 'rxjs'
import { defineLayer, prepareCanvasContext } from '@orbcharts/core'
import type { DefineMultiRendererLayerConfig, LayerSetupProps, ModelDatumMultivariate } from '@orbcharts/core'
import { bindCanvasHoverEvents, type CanvasHoverEventName } from '../../utils/canvasHoverEvents'
import { createCanvasTransition } from '../../utils/canvasTransition'
import { getD3TransitionEase } from '../../utils/d3Utils'
import type { Layout } from '../../types/PluginParams'
import type { DistributionData, DistributionPlotExtendContext as Context, DistributionPlotPluginParams as Plugin } from './types'

// The count axis and the bars must share the same baseline and vertical extent.
export function histogramRowBounds(height: number) {
  return { top: height * 0.09, bottom: height * 0.91 }
}

export function valueScale(domain: [number, number], width: number) {
  const inset = Math.min(8, width / 2)
  return scaleLinear().domain(domain).range([inset, width - inset])
}

export interface Mark {
  key: string
  datum: ModelDatumMultivariate
  members?: ModelDatumMultivariate[]
  x: number
  y: number
  path: string
  strokeWidth?: number
  fillOpacity?: number
  radius?: number
}

export function circlePath(radius: number) {
  const p = path()
  p.arc(0, 0, radius, 0, 2 * Math.PI)
  return p.toString()
}

export const labelValidator = { toBe: 'string', test: (value: unknown) => typeof value === 'string' }

const statistics = {
  From: ['fromLabel', '下界'],
  To: ['toLabel', '上界'],
  Count: ['countLabel', '筆數'],
  Low: ['lowLabel', '下鬚'],
  Q1: ['q1Label', '第一四分位數'],
  Median: ['medianLabel', '中位數'],
  Q3: ['q3Label', '第三四分位數'],
  High: ['highLabel', '上鬚'],
  Mean: ['meanLabel', '平均值'],
  Min: ['minLabel', '最小值'],
  Max: ['maxLabel', '最大值']
} as const

type Statistic = keyof typeof statistics
type Labels = Partial<Record<(typeof statistics)[Statistic][0], string>>

// 彙總圖形保留系列、原始資料與識別碼，Tooltip 顯示該圖形的統計維度。
export function summaryDatum(datum: ModelDatumMultivariate, name: string, labels: Labels, locale: string, values: Partial<Record<Statistic, number>>): ModelDatumMultivariate {
  const multivariate = (Object.keys(values) as Statistic[]).map((stat, index) => {
    const [key, chinese] = statistics[stat]
    const label = labels[key] ?? 'auto'
    const localized = locale.split('-')[0] === 'zh' ? chinese : stat
    return { name: label === 'auto' ? localized : label, value: values[stat]!, index }
  })
  return { ...datum, name, multivariate }
}

type Projection<P> = (data: DistributionData, layout: Layout, params: P, locale: string) => Mark[]
type Frame = Mark & { opacity: number, shape: Path2D }

export function distributionLayer<P extends object>(
  config: Omit<DefineMultiRendererLayerConfig<Context, Plugin, P>, 'setup'>,
  project: Projection<P>,
  report?: (context: Context, p: P | undefined) => void
) {
  function setup(props: LayerSetupProps<'svg' | 'canvas', Context, Plugin, P>) {
    const { context } = props
    const destroy$ = new Subject<void>()
    const svg = 'svgG' in props ? select(props.svgG).append('g') : undefined
    const canvas = 'canvas' in props ? props.canvas : undefined
    let size = { width: 0, height: 0 }
    if (report) props.layerParams$.pipe(takeUntil(destroy$)).subscribe(p => report(context, p))

    function emit(eventName: CanvasHoverEventName, m: Frame, event: MouseEvent) {
      context.eventTrigger$.next({
        pluginName: 'DistributionPlot', layerName: config.name, eventName, target: m.datum, event,
        data: m.members ? { highlightMembers: m.members } : undefined
      })
    }
    function fillOpacity(m: Frame) {
      const base = m.fillOpacity ?? 1
      const boost = m.members ? highlight.getEmphasis(m.key) * (Math.min(1, base * AREA_OPACITY_FACTOR) - base) : 0
      return m.opacity * (highlight.getOpacity(m.key, base) + boost)
    }
    function radius(m: Frame) {
      return m.radius ? m.radius + POINT_RADIUS_INCREASE * direct.getEmphasis(m.datum.id) : 0
    }
    const onPointer = (e: MouseEvent, m: Frame) => emit(e.type as CanvasHoverEventName, m, e)
    const transition = createCanvasTransition<Frame>({
      key: m => m.key,
      enter: m => ({ ...m, opacity: 0 }),
      interpolate: (a, b, t) => ({ ...b, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t,
        opacity: a.opacity + (b.opacity - a.opacity) * t }),
      draw: marks => {
        if (svg) {
          svg.selectAll<SVGPathElement, Frame>('path').data(marks, m => m.key).join('path')
            .attr('d', m => m.radius && radius(m) !== m.radius ? circlePath(radius(m)) : m.path)
            .attr('transform', m => `translate(${m.x},${m.y})`)
            .attr('fill', m => m.datum.color).attr('fill-opacity', fillOpacity)
            .attr('stroke', m => m.datum.color).attr('stroke-width', m => m.strokeWidth ?? 0)
            .attr('stroke-opacity', m => m.opacity * highlight.getOpacity(m.key))
            .attr('pointer-events', m => m.radius != null ? 'none' : null)
            .style('cursor', 'pointer').on('mouseover mouseout mousemove click', onPointer)
          svg.selectAll<SVGEllipseElement, Frame>('ellipse').data(marks.filter(m => m.radius), m => m.key)
            .join('ellipse').attr('cx', m => m.x).attr('cy', m => m.y)
            .attr('rx', m => m.radius!).attr('ry', m => m.radius!).attr('fill', 'transparent')
            .style('cursor', 'pointer').on('mouseover mouseout mousemove click', onPointer)
        } else if (canvas) {
          const ctx = prepareCanvasContext(canvas, size)
          if (!ctx) return
          for (const m of marks) {
            ctx.save()
            ctx.translate(m.x, m.y)
            ctx.fillStyle = m.datum.color
            ctx.globalAlpha = fillOpacity(m)
            if (m.radius && radius(m) !== m.radius) {
              ctx.beginPath()
              ctx.arc(0, 0, radius(m), 0, Math.PI * 2)
              ctx.fill()
            } else ctx.fill(m.shape)
            if (m.strokeWidth) {
              ctx.strokeStyle = m.datum.color
              ctx.globalAlpha = m.opacity * highlight.getOpacity(m.key)
              ctx.lineWidth = m.strokeWidth
              ctx.stroke(m.shape)
            }
            ctx.restore()
          }
        }
      }
    })
    const highlight = createHighlightMotion(() => transition.redraw())
    const direct = createHighlightMotion(() => transition.redraw())
    const events = canvas && bindCanvasHoverEvents<Frame>({
      canvas, emit, isSameTarget: (a, b) => a.key === b.key,
      hitTest(x, y) {
        const ctx = canvas.getContext('2d')
        if (!ctx) return null
        ctx.save()
        ctx.resetTransform()
        const hit = transition.getCurrent().findLast(m => {
          if (ctx.isPointInPath(m.shape, x - m.x, y - m.y)) return true
          if (!m.strokeWidth) return false
          ctx.lineWidth = m.strokeWidth
          return ctx.isPointInStroke(m.shape, x - m.x, y - m.y)
        })
        ctx.restore()
        return hit
      }
    })
    const geometry$ = combineLatest({ data: context.distribution$, layout: context.graphicLayout$, params: props.layerParams$, locale: context.locale$ }).pipe(
      debounceTime(0),
      map(({ data, layout, params, locale }) => {
        const marks = layout.width > 0 && layout.height > 0 ? project(data, layout, params, locale) : []
        return marks.map(m => ({ ...m, x: layout.left + m.x, y: layout.top + m.y, shape: new Path2D(m.path) }))
      }),
      shareReplay({ bufferSize: 1, refCount: true })
    )
    combineLatest([geometry$, context.highlightState$, props.pluginParams$]).pipe(takeUntil(destroy$))
      .subscribe(([marks, { ids, directId }, { styles }]) => {
        // A box and its first outlier can share a datum ID but have distinct mark keys.
        const keys = marks.filter(m => m.members ? hasHighlightMember(m.members, ids) : ids.has(m.datum.id))
        highlight.update(keys.map(m => m.key), styles, ids.size > 0)
        direct.update(directId == null ? [] : [directId], styles, ids.size > 0)
      })
    combineLatest({ marks: geometry$, params: props.pluginParams$, size: context.size$ })
      .pipe(debounceTime(0), takeUntil(destroy$)).subscribe(({ marks, params, size: nextSize }) => {
        size = nextSize
        transition.update(marks.map(m => ({
          ...m,
          opacity: 1
        })), { duration: params.styles.transitionDuration, ease: getD3TransitionEase(params.styles.transitionEase) })
      })
    return () => {
      destroy$.next()
      highlight.stop()
      direct.stop()
      transition.stop()
      events?.destroy()
      svg?.remove()
      report?.(context, undefined)
    }
  }
  return defineLayer<Context, Plugin, P>({ ...config, setup: { svg: setup, canvas: setup } })
}
