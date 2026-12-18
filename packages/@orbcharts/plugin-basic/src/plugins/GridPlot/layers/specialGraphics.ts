import { POINT_RADIUS_INCREASE } from '../../../../../../shared/highlight'
import { createProjectionDuration } from '../../../utils/projectionDuration'
import { createHighlightMotion } from '../../../../../../shared/highlightMotion'
import { easeCubic, now, select } from 'd3'
import { combineLatest, debounceTime, Subject, takeUntil } from 'rxjs'
import { defineLayer, prepareCanvasContext } from '@orbcharts/core'
import type { LayerSetupProps, Theme, DefineMultiRendererLayerConfig } from '@orbcharts/core'
import { createCanvasTransition } from '../../../utils/canvasTransition'
import { bindCanvasHoverEvents, type CanvasHoverEventName } from '../../../utils/canvasHoverEvents'
import { getD3TransitionEase } from '../../../utils/d3Utils'
import { createUniID } from '../../../utils/orbchartsUtils'
import { createValueToAxisScale } from '../../../utils/d3Scale'
import type { ComputedDatumGrid } from '../../../types/ComputedData'
import type { GridPlotExtendContext as Context, GridPlotPluginParams as Plugin } from '../types'

interface Rect { x: number, y: number, width: number, height: number }
export interface Mark extends Rect {
  datum: ComputedDatumGrid
  shape: 'rect' | 'circle'
  color: string
  part: string
  otherId?: string
  opacity?: number
}
export interface Panel {
  rows: ComputedDatumGrid[][]
  project: (x: number, y: number) => DOMPoint
  category: (index: number) => number
  value: (n: number) => number
  visible: (index: number) => boolean
  step: number
  width: number
  height: number
  reverse: boolean
  mirror: Set<string>
  theme: Theme
}
export function rectangle(a: DOMPoint, b: DOMPoint): Rect {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) }
}

type Frame = Mark & { key: string, clip: Rect, panel: number, opacity: number }
type Config<P extends object> = Omit<DefineMultiRendererLayerConfig<Context, Plugin, P>, 'setup'>

export function specialLayer<P extends object>(config: Config<P>, project: (panel: Panel, params: P) => Mark[],
  report?: (context: Context, params: P | null) => void) {
  function setup(props: LayerSetupProps<'svg' | 'canvas', Context, Plugin, P>) {
    const { context } = props
    const destroy$ = new Subject<void>()
    const root = 'svgG' in props ? select(props.svgG).append('g') : null
    const canvas = 'canvas' in props ? props.canvas : null
    const defs = root?.append('defs')
    const clipId = createUniID('GridPlot', config.name, 'clip')
    const isBubble = config.name === 'CategoryBubble'
    // Radius and position have separate clocks. Axis measurement can publish the
    // same projected center again while the size transition is still running.
    type CenterMotion = { fromX: number, fromY: number, x: number, y: number, start: number, duration: number }
    let centers = new Map<string, CenterMotion>()
    let previousView: { lo: number, hi: number, rootWidth: number, rootHeight: number, width: number, height: number, left: number, top: number } | undefined
    const projectionDuration = createProjectionDuration()
    let size = { width: 0, height: 0 }

    function emit(eventName: CanvasHoverEventName, m: Frame, event: MouseEvent) {
      context.eventTrigger$.next({ pluginName: 'GridPlot', layerName: config.name, eventName, target: m.datum, event })
    }
    const transition = createCanvasTransition<Frame>({
      key: m => m.key,
      enter: m => ({ ...m, opacity: 0 }),
      interpolate: (a, b, t) => {
        const width = a.width + (b.width - a.width) * t
        const height = a.height + (b.height - a.height) * t
        let y = a.y + (b.y - a.y) * t
        let x = a.x + (b.x - a.x) * t
        const center = centers.get(b.key)
        if (center) {
          const t = center.duration ? Math.min(1, (now() - center.start) / center.duration) : 1
          const move = easeCubic(t)
          x = center.fromX + (center.x - center.fromX) * move - width / 2
          y = center.fromY + (center.y - center.fromY) * move - height / 2
        }
        return { ...b, x, y, width, height, opacity: a.opacity + (b.opacity - a.opacity) * t }
      },
      draw(frames) {
        const marks = isBubble ? frames.filter(m =>
          m.x + m.width > m.clip.x && m.x < m.clip.x + m.clip.width &&
          m.y + m.height > m.clip.y && m.y < m.clip.y + m.clip.height
        ) : frames
        if (root) {
          root.selectAll<SVGRectElement, Frame>('rect.mark').data(marks, m => m.key).join('rect')
            .attr('class', 'mark').attr('x', m => m.x).attr('y', m => m.y)
            .attr('width', m => m.width).attr('height', m => m.height)
            .attr('rx', m => m.shape === 'circle' ? m.width / 2 : 0)
            .attr('fill', m => m.color).attr('opacity', markOpacity)
            .attr('clip-path', m => 'url(#' + clipId + '-' + m.panel + ')')
            .on('mouseover mousemove mouseout click', (e: MouseEvent, m) => emit(e.type as CanvasHoverEventName, m, e))
          if (hasDots) {
            // Keep the original rect as the event target.
            root.selectAll<SVGCircleElement, Frame>('circle.emphasis')
              .data(marks.filter(m => increase(m) > 0), m => m.key).join('circle')
              .attr('class', 'emphasis').attr('pointer-events', 'none')
              .attr('cx', m => m.x + m.width / 2).attr('cy', m => m.y + m.height / 2)
              .attr('r', m => m.width / 2 + increase(m)).attr('fill', m => m.color)
              .attr('opacity', markOpacity).attr('clip-path', m => 'url(#' + clipId + '-' + m.panel + ')')
          }
        } else if (canvas) {
          const ctx = prepareCanvasContext(canvas, size)
          if (!ctx) return
          for (const m of marks) {
            ctx.save()
            ctx.beginPath()
            ctx.rect(m.clip.x, m.clip.y, m.clip.width, m.clip.height)
            ctx.clip()
            ctx.globalAlpha = markOpacity(m)
            ctx.fillStyle = m.color
            if (m.shape === 'circle') {
              ctx.beginPath()
              ctx.ellipse(m.x + m.width / 2, m.y + m.height / 2, m.width / 2 + increase(m), m.height / 2 + increase(m), 0, 0, 2 * Math.PI)
              ctx.fill()
            } else ctx.fillRect(m.x, m.y, m.width, m.height)
            ctx.restore()
          }
        }
      }
    })
    const hasDots = config.name === 'Dumbbell' || config.name === 'Lollipop'
    const direct = hasDots ? createHighlightMotion(() => transition.redraw()) : null
    const highlight = createHighlightMotion(() => transition.redraw())
    function increase(m: Frame) {
      return direct && m.part === 'dot' ? POINT_RADIUS_INCREASE * direct.getEmphasis(m.datum.id) : 0
    }
    function markOpacity(mark: Frame) {
      if (isBubble) return highlight.getOpacity(mark.datum.id, mark.opacity)
      const opacity = highlight.getOpacity(mark.datum.id)
      return mark.opacity * (mark.otherId == null ? opacity : Math.max(opacity, highlight.getOpacity(mark.otherId)))
    }
    combineLatest([context.gridHighlightState$, props.pluginParams$]).pipe(takeUntil(destroy$))
      .subscribe(([{ ids, directId }, params]) => {
        highlight.update([...ids], params.styles)
        direct?.update(directId == null ? [] : [directId], params.styles)
      })
    const events = canvas && bindCanvasHoverEvents<Frame>({
      canvas, emit, isSameTarget: (a, b) => a.datum.id === b.datum.id,
      hitTest: (x, y) => transition.getCurrent().findLast(m => {
        if (x < m.clip.x || x > m.clip.x + m.clip.width || y < m.clip.y || y > m.clip.y + m.clip.height) return false
        const dx = (x - m.x) / m.width, dy = (y - m.y) / m.height
        if (m.shape === 'circle') return (dx - 0.5) ** 2 + (dy - 0.5) ** 2 <= 0.25
        return dx >= 0 && dx <= 1 && dy >= 0 && dy <= 1
      })
    })
    if (report) props.layerParams$.pipe(takeUntil(destroy$)).subscribe(p => report(context, p))
    combineLatest({
      rows: context.visibleComputedData$, domain: context.categoryScaleDomainValue$, limits: context.filteredMinMaxValue$,
      layout: context.layout$, axes: context.gridAxesTransform$, extent: context.gridAxesSize$, containers: context.gridContainerPosition$,
      theme: context.theme$, plugin: props.pluginParams$, params: props.layerParams$, size: context.size$
    }).pipe(debounceTime(0), takeUntil(destroy$)).subscribe(s => {
      size = s.size
      const { width, height } = s.extent
      const [lo, hi] = s.domain
      const reverse = s.plugin.categoryScale.reverse
      const step = width / (hi - lo || 1)
      const category = (i: number) => hi === lo ? width / 2 + (reverse ? lo - i : i - lo) * width : (reverse ? hi - i : i - lo) * step
      const value = createValueToAxisScale({ minValue: s.limits[0], maxValue: s.limits[0] === 0 && s.limits[1] === 0 ? 1 : s.limits[1],
        axisWidth: height, scaleDomain: s.plugin.valueScale.scaleDomain, scaleRange: s.plugin.valueScale.scaleRange })
      const panels = new Map<number, { rows: ComputedDatumGrid[][], matrix: DOMMatrix }>()
      for (const [i, row] of s.rows.entries()) {
        const c = s.containers[i]
        if (!c) continue
        if (!panels.has(c.slotIndex)) panels.set(c.slotIndex, { rows: [], matrix: new DOMMatrix()
          .translate(s.layout.left + c.translate[0], s.layout.top + c.translate[1]).scale(...c.scale).multiply(new DOMMatrix(s.axes.value)) })
        panels.get(c.slotIndex)!.rows.push(row)
      }
      const clips: { panel: number, clip: Rect }[] = []
      const marks: Frame[] = []
      const mirror = new Set(s.plugin.mirrorSeries)
      for (const [panel, { rows, matrix }] of panels) {
        const point = (x: number, y: number) => matrix.transformPoint({ x, y })
        const clip = rectangle(point(0, 0), point(width, height))
        clips.push({ panel, clip })
        const items = project({ rows, project: point, category, value, width, height, step, reverse, mirror,
          visible: i => i >= lo && i <= hi, theme: s.theme }, s.params)
        for (const m of items) {
          if (!(m.width > 0 && m.height > 0)) continue
          marks.push({ ...m, key: m.datum.id + ':' + m.part, clip, panel,
            opacity: m.opacity ?? 1 })
        }
      }
      defs?.selectAll<SVGClipPathElement, typeof clips[number]>('clipPath').data(clips, c => c.panel)
        .join('clipPath').attr('id', c => clipId + '-' + c.panel).selectAll('rect').data(c => [c.clip]).join('rect')
        .attr('x', c => c.x).attr('y', c => c.y).attr('width', c => c.width).attr('height', c => c.height)
      const styles = s.plugin.styles
      const moveDuration = projectionDuration(styles, [lo, hi, width, height, s.layout.left, s.layout.top, ...s.plugin.valueScale.scaleRange])
      if (isBubble) {
        const { rootWidth, rootHeight, left, top } = s.layout
        const correctingLayout = previousView && lo === previousView.lo && hi === previousView.hi
          && rootWidth === previousView.rootWidth && rootHeight === previousView.rootHeight
          && (width !== previousView.width || height !== previousView.height || left !== previousView.left || top !== previousView.top)
        previousView = { lo, hi, rootWidth, rootHeight, width, height, left, top }
        const start = now()
        const current = new Map(transition.getCurrent().map(m => [m.key, m]))
        const next = new Map<string, CenterMotion>()
        for (const m of marks) {
          const x = m.x + m.width / 2, y = m.y + m.height / 2
          const previous = centers.get(m.key)
          const from = current.get(m.key)
          next.set(m.key, previous && previous.x === x && previous.y === y ? previous : {
            x, y, fromX: from ? from.x + from.width / 2 : x, fromY: from ? from.y + from.height / 2 : y,
            start,
            // Retarget within the original movement when the axes refine the same viewport.
            duration: correctingLayout && previous
              ? Math.min(moveDuration, Math.max(0, previous.start + previous.duration - start))
              : moveDuration
          })
        }
        centers = next
      }
      const duration = isBubble ? Math.max(styles.transitionDuration, moveDuration) : moveDuration
      const ease = getD3TransitionEase(styles.transitionEase)
      // A shorter (or disabled) size transition must finish on its own clock.
      const shapeProgress = (t: number) => styles.transitionDuration > 0
        ? ease(Math.min(1, t * duration / styles.transitionDuration)) : 1
      transition.update(marks, { duration, ease: isBubble && duration > styles.transitionDuration ? shapeProgress : ease })
    })
    return () => {
      destroy$.next()
      highlight.stop()
      direct?.stop()
      transition.stop()
      events?.destroy()
      root?.remove()
      report?.(context, null)
    }
  }
  return defineLayer<Context, Plugin, P>({ ...config, setup: { svg: setup, canvas: setup } })
}
