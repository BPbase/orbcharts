import { createHighlightMotion } from '../../../../../shared/highlightMotion'
import { path, scaleLinear, select } from 'd3'
import { combineLatest, debounceTime, map, Subject, takeUntil } from 'rxjs'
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
      context.eventTrigger$.next({ pluginName: 'DistributionPlot', layerName: config.name, eventName, target: m.datum, event })
    }
    function opacity(mark: Frame) {
      let alpha = highlight.getOpacity(mark.datum.id)
      for (const member of mark.members ?? []) alpha = Math.max(alpha, highlight.getOpacity(member.id))
      return mark.opacity * alpha
    }
    const transition = createCanvasTransition<Frame>({
      key: m => m.key,
      enter: m => ({ ...m, opacity: 0 }),
      interpolate: (a, b, t) => ({ ...b, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t,
        opacity: a.opacity + (b.opacity - a.opacity) * t }),
      draw: marks => {
        if (svg) {
          svg.selectAll<SVGPathElement, Frame>('path').data(marks, m => m.key).join('path')
            .attr('d', m => m.path).attr('transform', m => `translate(${m.x},${m.y})`)
            .attr('opacity', m => opacity(m)).attr('fill', m => m.datum.color).attr('fill-opacity', m => m.fillOpacity ?? 1)
            .attr('stroke', m => m.datum.color).attr('stroke-width', m => m.strokeWidth ?? 0)
            .style('cursor', 'pointer').on('mouseover mouseout mousemove click', (e: MouseEvent, m) => emit(e.type as CanvasHoverEventName, m, e))
        } else if (canvas) {
          const ctx = prepareCanvasContext(canvas, size)
          if (!ctx) return
          for (const m of marks) {
            ctx.save()
            ctx.translate(m.x, m.y)
            ctx.fillStyle = m.datum.color
            ctx.globalAlpha = opacity(m) * (m.fillOpacity ?? 1)
            ctx.fill(m.shape)
            if (m.strokeWidth) {
              ctx.strokeStyle = m.datum.color
              ctx.globalAlpha = opacity(m)
              ctx.lineWidth = m.strokeWidth
              ctx.stroke(m.shape)
            }
            ctx.restore()
          }
        }
      }
    })
    const highlight = createHighlightMotion(() => transition.redraw())
    combineLatest([context.highlight$, props.pluginParams$]).pipe(takeUntil(destroy$))
      .subscribe(([rows, params]) => highlight.update(rows.map(d => d.id), params.styles))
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
      })
    )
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
      transition.stop()
      events?.destroy()
      svg?.remove()
      report?.(context, undefined)
    }
  }
  return defineLayer<Context, Plugin, P>({ ...config, setup: { svg: setup, canvas: setup } })
}
