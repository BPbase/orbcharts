import { createHighlightValues } from '../../../../../../shared/highlightValues'
import * as d3 from 'd3'
import { combineLatest, Subject, takeUntil } from 'rxjs'
import { defineLayer, prepareCanvasContext, validateObject } from '@orbcharts/core'
import type { LayerSetupProps, Theme } from '@orbcharts/core'
import { LAYER_INDEX_OF_GRAPHIC_GROUND } from '../../../const/layerIndex'
import { createClassName, getColor } from '../../../utils/orbchartsUtils'
import { DEFAULT_NETWORK_PLOT_GROUP_HULL_PARAMS } from '../defaults'
import { computeGroupHulls, type GroupHullItem } from '../hullLayout'
import type {
  NetworkPlotExtendContext,
  NetworkPlotGroupHullParams,
  NetworkPlotPluginParams
} from '../types'

const pluginName = 'NetworkPlot'
const layerName = 'GroupHull'

function parseDashArray (dash: string): number[] {
  if (!dash || dash === 'none') return []
  return dash
    .split(/[\s,]+/)
    .map(Number)
    .filter(v => Number.isFinite(v) && v >= 0)
}

function resolveLabelColor (item: GroupHullItem, colorType: NetworkPlotGroupHullParams['labelColorType'], theme: Theme): string {
  if (colorType === 'data') return item.color
  return getColor(colorType, theme)
}

function setupGroupHull (
  props: LayerSetupProps<'svg' | 'canvas', NetworkPlotExtendContext, NetworkPlotPluginParams, NetworkPlotGroupHullParams>
): () => void {
  const { context, pluginParams$, layerParams$ } = props
  const destroy$ = new Subject<void>()
  const isSvg = 'svgG' in props
  const rootG = isSvg
    ? d3.select(props.svgG)
        .append('g')
        .classed(createClassName(pluginName, layerName, 'group'), true)
        .style('pointer-events', 'none')
    : undefined
  const transformG = rootG?.append('g').classed(createClassName(pluginName, layerName, 'transform'), true)
  const hullG = transformG?.append('g').classed(createClassName(pluginName, layerName, 'hulls'), true)
  const labelG = transformG?.append('g').classed(createClassName(pluginName, layerName, 'labels'), true)
  const canvas = 'canvas' in props ? props.canvas : undefined

  // 向 NetworkPlot 回報分群聚集力道，驅動 ForceDirected / ForceDirectedBubble 的 clusterX / clusterY
  layerParams$.pipe(takeUntil(destroy$)).subscribe(params => {
    context.setGroupClusterStrength(Math.max(0, Math.min(1, params.clusterStrength)))
  })

  let redraw = () => {}
  let highlightedSeries = new Set<string>()
  const motion = createHighlightValues(() => redraw())
  combineLatest([context.graphHighlightNodes$, pluginParams$]).pipe(takeUntil(destroy$)).subscribe(([nodes, plugin]) => {
    highlightedSeries = new Set(nodes.map(n => n.series))
    motion.update(highlightedSeries.size ? plugin.styles.highlightEnterDuration : plugin.styles.highlightLeaveDuration)
  })
  combineLatest({
    scene: context.forceScene$,
    layout: context.layout$,
    size: context.size$,
    pluginParams: pluginParams$,
    layerParams: layerParams$,
    theme: context.theme$,
    fontSizePx: context.fontSizePx$
  }).pipe(
    takeUntil(destroy$)
  ).subscribe(({
    scene,
    layout,
    size,
    pluginParams,
    layerParams,
    theme,
    fontSizePx
  }) => {
    const hulls = computeGroupHulls(scene.nodes, layerParams.padding)
    const fill = (series: string) => motion.value('fill:' + series, !highlightedSeries.size ? layerParams.fillOpacity :
      highlightedSeries.has(series) ? Math.min(1, layerParams.fillOpacity * 1.6) : layerParams.fillOpacity * pluginParams.styles.unhighlightedOpacity)
    const stroke = (series: string) => motion.value('stroke:' + series,
      !highlightedSeries.size || highlightedSeries.has(series) ? 0.75 : pluginParams.styles.unhighlightedOpacity)
    const label = (series: string) => motion.value('label:' + series,
      !highlightedSeries.size || highlightedSeries.has(series) ? 1 : pluginParams.styles.unhighlightedOpacity)
    const bgColor = getColor('background', theme)
    const dashAttr = layerParams.strokeDashArray === 'none' ? null : layerParams.strokeDashArray
    const dashNums = parseDashArray(layerParams.strokeDashArray)
    const labelSize = Math.max(11, Math.round(fontSizePx * 0.92))
    const { x: tx, y: ty, k } = scene.transform

    redraw = () => {
      motion.beginFrame()
      if (rootG && transformG && hullG && labelG) {
        rootG.attr('transform', `translate(${layout.left}, ${layout.top})`)
        transformG.attr('transform', `translate(${tx}, ${ty}) scale(${k})`)

        hullG
          .selectAll<SVGPathElement, GroupHullItem>('path')
          .data(hulls, d => d.series)
          .join('path')
          .classed(createClassName(pluginName, layerName, 'hull'), true)
          .attr('d', d => d.path)
          .attr('fill', d => d.color)
          .attr('fill-opacity', d => fill(d.series))
          .attr('stroke', d => d.color)
          .attr('stroke-width', layerParams.strokeWidth / Math.max(0.25, k))
          .attr('stroke-opacity', d => stroke(d.series))
          .attr('stroke-dasharray', dashAttr)

        const labelData = layerParams.labelVisible ? hulls : []
        labelG
          .selectAll<SVGTextElement, GroupHullItem>('text')
          .data(labelData, d => d.series)
          .join('text')
          .classed(createClassName(pluginName, layerName, 'label'), true)
          .attr('x', d => d.labelX)
          .attr('y', d => d.labelY)
          .attr('text-anchor', 'middle')
          .attr('dominant-baseline', 'auto')
          .attr('font-size', `${labelSize / Math.max(0.5, k)}px`)
          .attr('font-weight', '600')
          .attr('fill', d => resolveLabelColor(d, layerParams.labelColorType, theme))
          .attr('opacity', d => label(d.series))
          .style('paint-order', 'stroke')
          .style('stroke', bgColor)
          .style('stroke-width', `${3 / Math.max(0.5, k)}px`)
          .style('stroke-linejoin', 'round')
          .text(d => d.series)
      } else if (canvas) {
        const ctx = prepareCanvasContext(canvas, size)
        if (!ctx) return
        const dpr = window.devicePixelRatio || 1
        ctx.setTransform(
          dpr * k, 0, 0, dpr * k,
          dpr * (layout.left + tx),
          dpr * (layout.top + ty)
        )

        const lineGen = d3.line<[number, number]>()
          .x(d => d[0])
          .y(d => d[1])
          .curve(d3.curveCatmullRomClosed.alpha(0.5))
          .context(ctx)

        for (const h of hulls) {
          const fillAlpha = fill(h.series)
          const strokeAlpha = stroke(h.series)
          ctx.beginPath()
          lineGen(h.polygon)
          if (fillAlpha > 0) {
            ctx.globalAlpha = fillAlpha
            ctx.fillStyle = h.color
            ctx.fill()
          }
          if (layerParams.strokeWidth > 0) {
            ctx.globalAlpha = strokeAlpha
            ctx.strokeStyle = h.color
            ctx.lineWidth = layerParams.strokeWidth / Math.max(0.25, k)
            ctx.setLineDash(dashNums)
            ctx.stroke()
            ctx.setLineDash([])
          }
        }

        if (layerParams.labelVisible) {
          const invScale = 1 / Math.max(0.5, k)
          ctx.font = `600 ${labelSize * invScale}px sans-serif`
          ctx.textAlign = 'center'
          ctx.textBaseline = 'alphabetic'
          ctx.lineJoin = 'round'
          for (const h of hulls) {
            ctx.globalAlpha = label(h.series)
            ctx.lineWidth = 3 * invScale
            ctx.strokeStyle = bgColor
            ctx.strokeText(h.series, h.labelX, h.labelY)
            ctx.fillStyle = resolveLabelColor(h, layerParams.labelColorType, theme)
            ctx.fillText(h.series, h.labelX, h.labelY)
          }
        }

        ctx.globalAlpha = 1
      }
    }
    redraw()
  })

  return () => {
    motion.stop()
    destroy$.next()
    context.setGroupClusterStrength(0)
    rootG?.remove()
  }
}

export const GroupHull = defineLayer<
  NetworkPlotExtendContext,
  NetworkPlotPluginParams,
  NetworkPlotGroupHullParams
>({
  name: layerName,
  defaultParams: DEFAULT_NETWORK_PLOT_GROUP_HULL_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC_GROUND,
  initShow: false,
  validator: (params) => {
    return validateObject(params, {
      padding: {
        toBe: 'non-negative number',
        test: v => typeof v === 'number' && Number.isFinite(v) && v >= 0
      },
      fillOpacity: {
        toBe: 'number between 0 and 1',
        test: v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1
      },
      strokeWidth: {
        toBe: 'non-negative number',
        test: v => typeof v === 'number' && Number.isFinite(v) && v >= 0
      },
      strokeDashArray: { toBeTypes: ['string'] },
      clusterStrength: {
        toBe: 'number between 0 and 1',
        test: v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1
      },
      labelVisible: { toBeTypes: ['boolean'] },
      labelColorType: { toBeTypes: ['string'] }
    })
  },
  setup: {
    svg: setupGroupHull,
    canvas: setupGroupHull
  }
})
