import { createProjectionDuration } from '../../../utils/projectionDuration'
import { createSegmentHighlight } from '../../../baseLayers/segmentHighlight'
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
import { drawRangePanels, inRangePanel, type RangePanel } from '../../../baseLayers/rangePanels'

type PanelMark = RangeMark & { panel: RangePanel }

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
    const plot = root?.append('g')
    let size = { width: 0, height: 0 }
    let layout = { left: 0, top: 0, width: 0, height: 0 }
    function emit(eventName: CanvasHoverEventName, mark: RangeMark, event: MouseEvent) {
      context.eventTrigger$.next({ pluginName: 'RangePlot', layerName: config.name, eventName, target: mark.datum, event })
    }

    const transition = createCanvasTransition<PanelMark>({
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
          plot.selectAll<SVGPathElement, PanelMark>('path')
            .data(marks, mark => mark.datum.id)
            .join(enter => enter.append('path')
              .style('cursor', 'pointer')
              .on('mouseover mouseout mousemove click', (e: MouseEvent, mark) => emit(e.type as CanvasHoverEventName, mark, e)))
            .attr('transform', m => `translate(${m.panel.left}, ${m.panel.top})`)
            .attr('clip-path', 'url(#' + clipId + ')')
            .attr('d', outline)
            .attr('fill', mark => mark.color)
            .attr('opacity', mark => opacity(mark))
        } else if (canvas) {
          const ctx = prepareCanvasContext(canvas, size)
          if (!ctx) return
          ctx.save()
          ctx.translate(layout.left, layout.top)
          drawRangePanels(ctx, marks, m => {
            ctx.fillStyle = m.color
            ctx.globalAlpha = opacity(m)
            ctx.beginPath()
            ctx.moveTo(...m.points[0])
            for (let i = 1; i < m.points.length; i++) ctx.lineTo(...m.points[i])
            ctx.closePath()
            ctx.fill()
          })
          ctx.restore()
        }
      }
    })

    const pointer = canvas && bindCanvasHoverEvents<RangeMark>({
      canvas,
      emit,
      isSameTarget: (a, b) => a.datum.id === b.datum.id,
      hitTest: (mouseX, mouseY) => {
        const px = mouseX - layout.left, py = mouseY - layout.top
        const ctx = canvas.getContext('2d')
        if (!ctx) return null
        ctx.save()
        ctx.resetTransform()
        const marks = transition.getCurrent()
        let hit: RangeMark | undefined
        // 由最上層向下測試，與 SVG 的繪製順序一致。
        for (let i = marks.length - 1; i >= 0; i--) {
          const mark = marks[i]
          if (!inRangePanel(mark.panel, px, py)) continue
          const x = px - mark.panel.left, y = py - mark.panel.top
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
    const highlight = createSegmentHighlight(() => transition.redraw())
    const opacity = (mark: RangeMark) => mark.band
      ? highlight.fill(mark.band, mark.opacity) : highlight.opacity([mark.datum], mark.opacity)
    const marks$ = combineLatest([context.rangePanels$, indexes$, context.theme$, props.layerParams$]).pipe(
      map(([panels, indexes, theme, params]) => panels.flatMap(panel =>
        project({ ...panel, indexes, theme }, params).map(mark => ({ ...mark, panel })))),
      shareReplay({ bufferSize: 1, refCount: true })
    )
    const segments$ = marks$.pipe(map(marks => marks.flatMap(m =>
      m.band ? m.band[0] === m.datum ? [m.band] : [] : [[m.datum]])))
    combineLatest([segments$, context.gridHighlightState$, props.pluginParams$]).pipe(takeUntil(destroy$))
      .subscribe(([segments, state, params]) => highlight.update(segments, state, params.styles))
    const projectionDuration = createProjectionDuration()
    combineLatest([marks$, context.layout$, context.size$, props.pluginParams$, context.ordinalScale$, context.containerSize$])
      .pipe(debounceTime(0), takeUntil(destroy$)).subscribe(([marks, nextLayout, nextSize, { styles }, scale, panelSize]) => {
        size = nextSize
        layout = nextLayout
        root?.attr('transform', `translate(${layout.left}, ${layout.top})`)
        clip?.attr('width', panelSize.width).attr('height', panelSize.height)
        transition.update(marks, { duration: projectionDuration(styles, [...scale.domain(), ...scale.range(), panelSize.width, panelSize.height]), ease: getD3TransitionEase(styles.transitionEase) })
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
