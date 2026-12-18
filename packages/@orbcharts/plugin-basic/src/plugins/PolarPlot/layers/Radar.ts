import { AREA_OPACITY_FACTOR, dimOpacity, hasHighlightMember, highlightStrokeWidth, POINT_RADIUS_INCREASE } from '../../../../../../shared/highlight'
import { createHighlightValues } from '../../../../../../shared/highlightValues'
import { isLineCurve } from '../../../utils/d3Registry'
import * as d3 from 'd3'
import { combineLatest, debounceTime, Subject, takeUntil } from 'rxjs'
import { defineLayer, prepareCanvasContext, validateObject } from '@orbcharts/core'
import type { LayerSetupProps, Theme } from '@orbcharts/core'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import { bindCanvasHoverEvents, type CanvasHoverEventName } from '../../../utils/canvasHoverEvents'
import { createCanvasTransition } from '../../../utils/canvasTransition'
import { getD3Curve } from '../../../utils/d3Registry'
import { getD3TransitionEase } from '../../../utils/d3Utils'
import { createClassName, getColor } from '../../../utils/orbchartsUtils'
import { DEFAULT_POLAR_RADAR_PARAMS } from '../defaults'
import {
  computeRadarLayout,
  hitTestRadar,
  polarToCartesian,
  type RadarSeriesItem,
  type RadarVertexItem
} from '../polarLayout'
import type {
  PolarGeometry,
  PolarPlotExtendContext,
  PolarPlotPluginParams,
  PolarPlotRadarParams
} from '../types'

const pluginName = 'PolarPlot'
const layerName = 'Radar'

interface RadarDrawSeriesItem extends RadarSeriesItem {
  strokeOpacity: number
  fillOpacity: number
  lineWidth: number
}

function setupRadar (
  props: LayerSetupProps<'svg' | 'canvas', PolarPlotExtendContext, PolarPlotPluginParams, PolarPlotRadarParams>
): () => void {
  const { context, pluginParams$, layerParams$ } = props
  const destroy$ = new Subject<void>()
  const svgGEl = 'svgG' in props ? props.svgG : null
  const rootG = svgGEl
    ? d3.select(svgGEl).append('g').classed(createClassName(pluginName, layerName, 'group'), true)
    : undefined
  const polygonG = rootG?.append('g').classed(createClassName(pluginName, layerName, 'polygons'), true)
  const pointG = rootG?.append('g').classed(createClassName(pluginName, layerName, 'points'), true)
  const canvas = 'canvas' in props ? props.canvas : undefined

  let currentSize = { width: 0, height: 0 }
  let currentGeometry: PolarGeometry = {
    cx: 0, cy: 0, innerRadius: 0, outerRadius: 0, startAngle: 0, endAngle: Math.PI * 2
  }
  let currentLayerParams: PolarPlotRadarParams = DEFAULT_POLAR_RADAR_PARAMS
  let currentTheme: Theme | null = null
  let currentComputedData: any = []
  let activeIds: ReadonlySet<string> = new Set()
  let directId: string | null = null
  let currentUnhighlightedOpacity = 0.3
  const motion = createHighlightValues(() => transition.redraw())
  const pointBoost = (id: string) => motion.value('point:' + id, Number(id === directId))
  const pointOpacity = (id: string) => motion.value('alpha:' + id,
    !activeIds.size || activeIds.has(id) ? 1 : currentUnhighlightedOpacity)
  function polygonStyle(s: RadarDrawSeriesItem) {
    const selected = hasHighlightMember(s.vertices, activeIds)
    const dim = activeIds.size > 0 && !selected
    const fill = selected ? Math.min(1, s.fillOpacity * AREA_OPACITY_FACTOR) : s.fillOpacity
    return {
      fill: motion.value('fill:' + s.series, dim ? dimOpacity(fill, currentUnhighlightedOpacity) : fill),
      stroke: motion.value('stroke:' + s.series, dim ? dimOpacity(s.strokeOpacity, currentUnhighlightedOpacity) : s.strokeOpacity),
      width: motion.value('width:' + s.series, highlightStrokeWidth(s.lineWidth, Number(selected)))
    }
  }

  const emitVertexEvent = (eventName: CanvasHoverEventName, vertex: RadarVertexItem, event: MouseEvent) => {
    context.eventTrigger$.next({
      pluginName,
      layerName,
      eventName,
      target: vertex.datum,
      data: currentComputedData,
      event
    })
  }

  const transition = createCanvasTransition<RadarDrawSeriesItem>({
    key: s => s.series,
    enter: s => ({
      ...s,
      strokeOpacity: 0.2,
      fillOpacity: 0,
      vertices: s.vertices.map(v => {
        const r0 = currentGeometry.innerRadius
        const p0 = polarToCartesian(currentGeometry.cx, currentGeometry.cy, r0, v.angle)
        return { ...v, radius: r0, x: p0.x, y: p0.y }
      })
    }),
    interpolate: (from, to, t) => {
      const vertices = from.vertices.length === to.vertices.length
        ? to.vertices.map((tv, i) => {
            const fv = from.vertices[i]
            const r = fv.radius + (tv.radius - fv.radius) * t
            const a = fv.angle + (tv.angle - fv.angle) * t
            const p = polarToCartesian(currentGeometry.cx, currentGeometry.cy, r, a)
            return { ...tv, radius: r, angle: a, x: p.x, y: p.y }
          })
        : to.vertices
      return {
        ...to,
        strokeOpacity: from.strokeOpacity + (to.strokeOpacity - from.strokeOpacity) * t,
        fillOpacity: from.fillOpacity + (to.fillOpacity - from.fillOpacity) * t,
        lineWidth: from.lineWidth + (to.lineWidth - from.lineWidth) * t,
        vertices
      }
    },
    draw: seriesList => {
      motion.beginFrame()
      const lp = currentLayerParams
      const theme = currentTheme
      if (!theme) return
      const bgColor = getColor('background', theme)
      const curveFactory = getD3Curve(lp.lineCurve)
      const { cx, cy } = currentGeometry

      const polygons = seriesList.map(s => ({ ...s, style: polygonStyle(s) }))
      if (polygonG && pointG) {
        polygonG.attr('transform', `translate(${cx}, ${cy})`)
        pointG.attr('transform', `translate(${cx}, ${cy})`)

        const radialLine = d3.lineRadial<RadarVertexItem>()
          .angle(d => d.angle)
          .radius(d => d.radius)
          .curve(curveFactory)

        polygonG
          .selectAll<SVGPathElement, typeof polygons[number]>('path')
          .data(polygons, d => d.series)
          .join('path')
          .classed(createClassName(pluginName, layerName, 'polygon'), true)
          .attr('d', d => radialLine(d.vertices) ?? '')
          .attr('fill', d => lp.fillVisible ? d.color : 'none')
          .attr('fill-opacity', d => lp.fillVisible ? d.style.fill : 0)
          .attr('stroke', d => d.color)
          .attr('stroke-width', d => d.style.width)
          .attr('stroke-opacity', d => d.style.stroke)
          .attr('stroke-linejoin', 'round')
          .style('cursor', 'pointer')
          .on('mouseover mousemove mouseout click', (event: MouseEvent, seriesItem) => {
            if (seriesItem.vertices.length === 0 || !svgGEl) return
            const [mx, my] = d3.pointer(event, svgGEl)
            let best = seriesItem.vertices[0]
            let bestDist = Infinity
            for (const v of seriesItem.vertices) {
              const dist = Math.hypot(mx - v.x, my - v.y)
              if (dist < bestDist) {
                bestDist = dist
                best = v
              }
            }
            event.stopPropagation()
            emitVertexEvent(event.type as CanvasHoverEventName, best, event)
          })

        const flatVertices = lp.pointVisible && lp.pointRadius > 0
          ? seriesList.flatMap(s => s.vertices.map(vertex => ({
              vertex, emphasis: pointBoost(vertex.id), opacity: pointOpacity(vertex.id)
            })))
          : []

        pointG
          .selectAll<SVGCircleElement, (typeof flatVertices)[number]>('circle')
          .data(flatVertices, d => d.vertex.id)
          .join('circle')
          .classed(createClassName(pluginName, layerName, 'point'), true)
          .attr('cx', d => d.vertex.x - cx)
          .attr('cy', d => d.vertex.y - cy)
          .attr('r', d => lp.pointRadius + POINT_RADIUS_INCREASE * d.emphasis)
          .attr('fill', d => d.vertex.color)
          .attr('fill-opacity', d => d.opacity)
          .attr('stroke', bgColor)
          .attr('stroke-width', d => highlightStrokeWidth(1.5, d.emphasis))
          .attr('stroke-opacity', d => d.opacity)
          .attr('pointer-events', 'none')
        pointG.selectAll<SVGEllipseElement, typeof flatVertices[number]>('ellipse')
          .data(flatVertices, d => d.vertex.id).join('ellipse')
          .attr('cx', d => d.vertex.x - cx).attr('cy', d => d.vertex.y - cy)
          .attr('rx', lp.pointRadius + 0.75).attr('ry', lp.pointRadius + 0.75)
          .attr('fill', 'transparent')
          .style('cursor', 'pointer')
          .on('mouseover mousemove mouseout click', (event: MouseEvent, d) => {
            event.stopPropagation()
            emitVertexEvent(event.type as CanvasHoverEventName, d.vertex, event)
          })
      } else if (canvas) {
        const ctx = prepareCanvasContext(canvas, currentSize)
        if (!ctx) return
        ctx.save()
        ctx.translate(cx, cy)

        const radialLine = d3.lineRadial<RadarVertexItem>()
          .angle(d => d.angle)
          .radius(d => d.radius)
          .curve(curveFactory)
          .context(ctx)

        // 先畫全部多邊形與折線
        for (const s of polygons) {
          if (s.vertices.length === 0) continue
          ctx.beginPath()
          radialLine(s.vertices)
          if (lp.fillVisible && s.fillOpacity > 0) {
            ctx.globalAlpha = s.style.fill
            ctx.fillStyle = s.color
            ctx.fill()
          }
          if (s.lineWidth > 0) {
            ctx.globalAlpha = s.style.stroke
            ctx.strokeStyle = s.color
            ctx.lineWidth = s.style.width
            ctx.lineJoin = 'round'
            ctx.stroke()
          }
        }

        // 再畫所有頂點圓點，避免被其他系列的線遮住
        if (lp.pointVisible && lp.pointRadius > 0) {
          for (const s of seriesList) {
            for (const v of s.vertices) {
              const r = lp.pointRadius + POINT_RADIUS_INCREASE * pointBoost(v.id)
              ctx.beginPath()
              ctx.arc(v.x - cx, v.y - cy, Math.max(0, r), 0, Math.PI * 2)
              ctx.globalAlpha = pointOpacity(v.id)
              ctx.fillStyle = v.color
              ctx.fill()
              ctx.strokeStyle = bgColor
              ctx.lineWidth = highlightStrokeWidth(1.5, pointBoost(v.id))
              ctx.stroke()
            }
          }
        }

        ctx.globalAlpha = 1
        ctx.restore()
      }
    }
  })

  const pointer = canvas
    ? bindCanvasHoverEvents<RadarVertexItem>({
        canvas,
        hitTest: (x, y) =>
          hitTestRadar(
            transition.getCurrent(),
            x,
            y,
            Math.max(8, currentLayerParams.pointRadius + 4)
          ),
        isSameTarget: (a, b) => a.id === b.id,
        emit: emitVertexEvent,
        stopPropagation: true
      })
    : null

  combineLatest([context.gridHighlightState$, pluginParams$]).pipe(takeUntil(destroy$)).subscribe(([state, plugin]) => {
    activeIds = state.ids
    directId = state.directId
    currentUnhighlightedOpacity = plugin.styles.unhighlightedOpacity
    motion.update(activeIds.size ? plugin.styles.highlightEnterDuration : plugin.styles.highlightLeaveDuration)
  })
  combineLatest({
    visibleData: context.visibleComputedData$,
    categoryLabels: context.categoryLabels$,
    domain: context.unstackedValueDomain$,
    geometry: context.polarGeometry$,
    pluginParams: pluginParams$,
    layerParams: layerParams$,
    theme: context.theme$,
    size: context.size$,
    computedData: context.computedData$
  }).pipe(
    debounceTime(0),
    takeUntil(destroy$)
  ).subscribe(({
    visibleData,
    categoryLabels,
    domain,
    geometry,
    pluginParams,
    layerParams,
    theme,
    size,
    computedData
  }) => {
    currentSize = size
    currentGeometry = geometry
    currentLayerParams = layerParams
    currentTheme = theme
    currentComputedData = computedData
    currentUnhighlightedOpacity = pluginParams.styles.unhighlightedOpacity

    const baseSeries = computeRadarLayout(visibleData, categoryLabels.length, domain, geometry)
    const drawSeries = baseSeries.map(s => ({
      ...s, strokeOpacity: 1, fillOpacity: layerParams.fillVisible ? layerParams.fillOpacity : 0,
      lineWidth: layerParams.lineWidth
    }))

    transition.update(drawSeries, {
      duration: pluginParams.styles.transitionDuration,
      ease: getD3TransitionEase(pluginParams.styles.transitionEase)
    })
  })

  return () => {
    destroy$.next()
    motion.stop()
    transition.stop()
    pointer?.destroy()
    rootG?.remove()
  }
}

export const Radar = defineLayer<
  PolarPlotExtendContext,
  PolarPlotPluginParams,
  PolarPlotRadarParams
>({
  name: layerName,
  defaultParams: DEFAULT_POLAR_RADAR_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC,
  initShow: true,
  validator: (params) => {
    return validateObject(params, {
      lineCurve: { toBe: 'LineCurve', test: isLineCurve },
      lineWidth: {
        toBe: 'non-negative number',
        test: v => typeof v === 'number' && Number.isFinite(v) && v >= 0
      },
      fillVisible: { toBeTypes: ['boolean'] },
      fillOpacity: {
        toBe: 'number between 0 and 1',
        test: v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1
      },
      pointVisible: { toBeTypes: ['boolean'] },
      pointRadius: {
        toBe: 'non-negative number',
        test: v => typeof v === 'number' && Number.isFinite(v) && v >= 0
      }
    })
  },
  setup: {
    svg: setupRadar,
    canvas: setupRadar
  }
})
