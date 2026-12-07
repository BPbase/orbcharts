import { createProjectionDuration } from '../../../utils/projectionDuration'
import { createHighlightMotion } from '../../../../../../shared/highlightMotion'
import { select } from 'd3'
import { combineLatest, debounceTime, distinctUntilChanged, map, shareReplay, Subject, takeUntil } from 'rxjs'
import { defineLayer, prepareCanvasContext } from '@orbcharts/core'
import type { DefineMultiRendererLayerConfig, LayerSetupProps } from '@orbcharts/core'
import { bindCanvasHoverEvents, type CanvasHoverEventName } from '../../../utils/canvasHoverEvents'
import { createCanvasTransition } from '../../../utils/canvasTransition'
import { getD3TransitionEase } from '../../../utils/d3Utils'
import { resolveDimensionIndexes, type DimensionsParam } from '../../../utils/dimensions'
import { createUniID } from '../../../utils/orbchartsUtils'
import type { RangePlotExtendContext as Context, RangePlotPluginParams as Plugin } from '../types'
import type { RangeMark, Projection } from '../rangeGeometry'

function outline(mark: RangeMark) {
  return 'M' + mark.points.map(([x, y]) => x + ',' + y).join('L') + 'Z'
}

export function rangeGraphic<P extends object>(
  config: Omit<DefineMultiRendererLayerConfig<Context, Plugin, P>, 'setup'>,
  count: number,
  dimensions: (params: P) => DimensionsParam,
  project: (projection: Projection, params: P) => RangeMark[]
) {
  function setup(props: LayerSetupProps<'svg' | 'canvas', Context, Plugin, P>) {
    const { context } = props
    const destroy$ = new Subject<void>()
    const canvas = 'canvas' in props ? props.canvas : undefined
    const root = 'svgG' in props ? select(props.svgG).append('g') : undefined
    const clipId = createUniID('RangePlot', config.name, 'clip')
    const clip = root?.append('defs').append('clipPath').attr('id', clipId).append('rect')
    const plot = root?.append('g').attr('clip-path', 'url(#' + clipId + ')')
    let size = { width: 0, height: 0 }
    let layout = { left: 0, top: 0, width: 0, height: 0 }
    function emit(eventName: CanvasHoverEventName, mark: RangeMark, event: MouseEvent) {
      context.eventTrigger$.next({ pluginName: 'RangePlot', layerName: config.name, eventName, target: mark.datum, event })
    }

    const transition = createCanvasTransition<RangeMark>({
      key: m => m.datum.id,
      enter: m => ({ ...m, opacity: 0 }),
      interpolate: (from, to, t) => ({
        ...to,
        opacity: from.opacity + (to.opacity - from.opacity) * t,
        points: to.points.map(([x, y], i) => {
          const [startX, startY] = from.points[i]
          return [startX + (x - startX) * t, startY + (y - startY) * t]
        })
      }),
      draw: marks => {
        if (plot) {
          plot.selectAll<SVGPathElement, RangeMark>('path')
            .data(marks, mark => mark.datum.id)
            .join(enter => enter.append('path')
              .style('cursor', 'pointer')
              .on('mouseover mouseout mousemove click', (e: MouseEvent, mark) => emit(e.type as CanvasHoverEventName, mark, e)))
            .attr('d', outline)
            .attr('fill', mark => mark.color)
            .attr('opacity', mark => mark.opacity * highlight.getOpacity(mark.datum.id))
        } else if (canvas) {
          const ctx = prepareCanvasContext(canvas, size)
          if (!ctx) return
          ctx.save()
          ctx.translate(layout.left, layout.top)
          ctx.beginPath()
          ctx.rect(0, 0, layout.width, layout.height)
          ctx.clip()
          for (const m of marks) {
            ctx.fillStyle = m.color
            ctx.globalAlpha = m.opacity * highlight.getOpacity(m.datum.id)
            ctx.beginPath()
            ctx.moveTo(...m.points[0])
            for (let i = 1; i < m.points.length; i++) ctx.lineTo(...m.points[i])
            ctx.closePath()
            ctx.fill()
          }
          ctx.restore()
        }
      }
    })

    const pointer = canvas && bindCanvasHoverEvents<RangeMark>({
      canvas,
      emit,
      isSameTarget: (a, b) => a.datum.id === b.datum.id,
      hitTest: (mouseX, mouseY) => {
        const x = mouseX - layout.left, y = mouseY - layout.top
        if (x < 0 || y < 0 || x > layout.width || y > layout.height) return null
        const ctx = canvas.getContext('2d')
        if (!ctx) return null
        ctx.save()
        ctx.resetTransform()
        const marks = transition.getCurrent()
        let hit: RangeMark | undefined
        // 由最上層向下測試，與 SVG 的繪製順序一致。
        for (let i = marks.length - 1; i >= 0; i--) {
          const mark = marks[i]
          if (mark.points.every(p => p[0] < x) || mark.points.every(p => p[0] > x)) continue
          if (ctx.isPointInPath(new Path2D(outline(mark)), x, y)) {
            hit = mark
            break
          }
        }
        ctx.restore()
        return hit
      }
    })
    const indexes$ = combineLatest([props.layerParams$, context.dimensionNames$]).pipe(
      map(([params, names]) => resolveDimensionIndexes(dimensions(params), names, count)),
      distinctUntilChanged((a, b) => a.every((v, i) => v === b[i])), shareReplay({ bufferSize: 1, refCount: true }))
    indexes$.pipe(takeUntil(destroy$)).subscribe(indexes => context.updateValueDimensions(config.name, indexes))
    const highlight = createHighlightMotion(() => transition.redraw())
    combineLatest([context.gridHighlight$, props.pluginParams$]).pipe(takeUntil(destroy$))
      .subscribe(([rows, params]) => highlight.update(rows.map(d => d.id), params.styles))
    const marks$ = combineLatest([context.visibleComputedData$, indexes$, context.ordinalScale$, context.valueScale$, context.theme$, props.layerParams$])
      .pipe(debounceTime(0), map(([rows, indexes, x, y, theme, params]) => project({ rows, indexes, x, y, theme }, params)))
    const projectionDuration = createProjectionDuration()
    combineLatest([marks$, context.layout$, context.size$, props.pluginParams$, context.ordinalScale$])
      .pipe(debounceTime(0), takeUntil(destroy$)).subscribe(([marks, nextLayout, nextSize, { styles }, scale]) => {
        size = nextSize
        layout = nextLayout
        root?.attr('transform', `translate(${layout.left}, ${layout.top})`)
        clip?.attr('width', Math.max(0, layout.width)).attr('height', Math.max(0, layout.height))
        transition.update(marks, { duration: projectionDuration(styles, [...scale.domain(), ...scale.range(), nextLayout.height]), ease: getD3TransitionEase(styles.transitionEase) })
      })
    return () => {
      destroy$.next()
      highlight.stop()
      transition.stop()
      pointer?.destroy()
      root?.remove()
      context.updateValueDimensions(config.name, null)
    }
  }
  return defineLayer<Context, Plugin, P>({ ...config, setup: { svg: setup, canvas: setup } })
}
