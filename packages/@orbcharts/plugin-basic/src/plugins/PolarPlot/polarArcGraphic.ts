import { createHighlightMotion } from '../../../../../shared/highlightMotion'
import * as d3 from 'd3'
import { combineLatest, debounceTime, Subject, takeUntil, type Observable } from 'rxjs'
import { prepareCanvasContext } from '@orbcharts/core'
import type { ColorType, LayerSetupProps, Theme } from '@orbcharts/core'
import { bindCanvasHoverEvents, type CanvasHoverEventName } from '../../utils/canvasHoverEvents'
import { createCanvasTransition } from '../../utils/canvasTransition'
import { getD3TransitionEase } from '../../utils/d3Utils'
import { createClassName, getColor } from '../../utils/orbchartsUtils'
import { hitTestPolarArc, type PolarArcItem } from './polarLayout'
import type { PolarGeometry, PolarPlotExtendContext, PolarPlotPluginParams } from './types'

interface PolarArcDrawItem extends PolarArcItem {
  opacity: number
}

export interface PolarArcStyleParams {
  cornerRadius: number
  strokeColorType: ColorType
  strokeWidth: number
}

/**
 * RadialBar 與 RadialStackedBar 共用的極座標弧形長條繪製器（同時支援 svg 與 canvas）。
 * 兩版共用同一份補間資料與 d3.arc() 幾何，確保外觀、動畫、highlight 與事件完全一致。
 */
export function setupPolarArcLayer<P extends PolarArcStyleParams> (
  props: LayerSetupProps<'svg' | 'canvas', PolarPlotExtendContext, PolarPlotPluginParams, P>,
  layerName: string,
  items$: Observable<PolarArcItem[]>
): () => void {
  const { context, pluginParams$, layerParams$ } = props
  const destroy$ = new Subject<void>()
  const isSvg = 'svgG' in props
  const rootG = isSvg
    ? d3.select(props.svgG).append('g').classed(createClassName('PolarPlot', layerName, 'group'), true)
    : undefined
  const canvas = 'canvas' in props ? props.canvas : undefined

  let currentSize = { width: 0, height: 0 }
  let currentGeometry: PolarGeometry = {
    cx: 0, cy: 0, innerRadius: 0, outerRadius: 0, startAngle: 0, endAngle: Math.PI * 2
  }
  let currentLayerParams: P | null = null
  let currentTheme: Theme | null = null
  let currentComputedData: any = []

  const emitEvent = (eventName: CanvasHoverEventName, item: PolarArcItem, event: MouseEvent) => {
    context.eventTrigger$.next({
      pluginName: 'PolarPlot',
      layerName,
      eventName,
      target: item.datum,
      data: currentComputedData,
      event
    })
  }

  const transition = createCanvasTransition<PolarArcDrawItem>({
    key: d => d.id,
    enter: d => ({
      ...d,
      outerRadius: d.innerRadius,
      opacity: 0.3
    }),
    interpolate: (from, to, t) => ({
      ...to,
      startAngle: from.startAngle + (to.startAngle - from.startAngle) * t,
      endAngle: from.endAngle + (to.endAngle - from.endAngle) * t,
      innerRadius: from.innerRadius + (to.innerRadius - from.innerRadius) * t,
      outerRadius: from.outerRadius + (to.outerRadius - from.outerRadius) * t,
      opacity: from.opacity + (to.opacity - from.opacity) * t
    }),
    draw: items => {
      const lp = currentLayerParams
      const theme = currentTheme
      if (!lp || !theme) return

      const strokeColor = lp.strokeColorType === 'none' || lp.strokeWidth <= 0
        ? 'none'
        : getColor(lp.strokeColorType, theme)
      const strokeWidth = strokeColor === 'none' ? 0 : lp.strokeWidth

      const arcGen = d3.arc<PolarArcDrawItem>()
        .innerRadius(d => Math.max(0, d.innerRadius))
        .outerRadius(d => Math.max(0, d.outerRadius))
        .startAngle(d => d.startAngle)
        .endAngle(d => d.endAngle)
        .cornerRadius(Math.max(0, lp.cornerRadius))

      if (rootG) {
        rootG.attr('transform', `translate(${currentGeometry.cx}, ${currentGeometry.cy})`)
        rootG
          .selectAll<SVGPathElement, PolarArcDrawItem>('path')
          .data(items, d => d.id)
          .join('path')
          .classed(createClassName('PolarPlot', layerName, 'bar'), true)
          .attr('d', d => arcGen(d) ?? '')
          .attr('fill', d => d.color)
          .attr('fill-opacity', d => d.opacity * highlight.getOpacity(d.id))
          .attr('stroke', strokeColor)
          .attr('stroke-width', strokeWidth)
          .attr('stroke-opacity', d => d.opacity * highlight.getOpacity(d.id))
          .style('cursor', 'pointer')
          .on('mouseover mousemove mouseout click', (event: MouseEvent, d) => {
            event.stopPropagation()
            emitEvent(event.type as CanvasHoverEventName, d, event)
          })
      } else if (canvas) {
        const ctx = prepareCanvasContext(canvas, currentSize)
        if (!ctx) return
        ctx.save()
        ctx.translate(currentGeometry.cx, currentGeometry.cy)
        const canvasArc = d3.arc<PolarArcDrawItem>()
          .innerRadius(d => Math.max(0, d.innerRadius))
          .outerRadius(d => Math.max(0, d.outerRadius))
          .startAngle(d => d.startAngle)
          .endAngle(d => d.endAngle)
          .cornerRadius(Math.max(0, lp.cornerRadius))
          .context(ctx)

        for (const item of items) {
          if (item.outerRadius <= item.innerRadius + 0.05 || item.endAngle <= item.startAngle + 1e-6) {
            continue
          }
          ctx.beginPath()
          canvasArc(item)
          ctx.globalAlpha = item.opacity * highlight.getOpacity(item.id)
          ctx.fillStyle = item.color
          ctx.fill()
          if (strokeWidth > 0 && strokeColor !== 'none') {
            ctx.strokeStyle = strokeColor
            ctx.lineWidth = strokeWidth
            ctx.stroke()
          }
        }
        ctx.globalAlpha = 1
        ctx.restore()
      }
    }
  })

  const pointer = canvas
    ? bindCanvasHoverEvents<PolarArcDrawItem>({
        canvas,
        hitTest: (x, y) => hitTestPolarArc(transition.getCurrent(), currentGeometry.cx, currentGeometry.cy, x, y) as PolarArcDrawItem | null,
        isSameTarget: (a, b) => a.id === b.id,
        emit: emitEvent,
        stopPropagation: true
      })
    : null

  const highlight = createHighlightMotion(() => transition.redraw())
  combineLatest([context.gridHighlight$, pluginParams$]).pipe(takeUntil(destroy$))
    .subscribe(([rows, params]) => highlight.update(rows.map(d => d.id), params.styles))
  combineLatest({
    items: items$,
    geometry: context.polarGeometry$,
    pluginParams: pluginParams$,
    layerParams: layerParams$,
    theme: context.theme$,
    size: context.size$,
    computedData: context.computedData$
  }).pipe(
    debounceTime(0),
    takeUntil(destroy$)
  ).subscribe(({ items, geometry, pluginParams, layerParams, theme, size, computedData }) => {
    currentSize = size
    currentGeometry = geometry
    currentLayerParams = layerParams
    currentTheme = theme
    currentComputedData = computedData

    const drawItems = items.map(item => ({ ...item, opacity: 1 }))
    transition.update(drawItems, {
      duration: pluginParams.styles.transitionDuration,
      ease: getD3TransitionEase(pluginParams.styles.transitionEase)
    })
  })

  return () => {
    destroy$.next()
    highlight.stop()
    transition.stop()
    pointer?.destroy()
    rootG?.remove()
  }
}
