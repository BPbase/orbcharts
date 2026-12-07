import { extent, select } from 'd3'
import { combineLatest, debounceTime, Subject, takeUntil } from 'rxjs'
import { defineSVGLayer, resolveThemeColors, validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_BG } from '../../../const/layerIndex'
import { annotationPanels, panelViewports } from '../annotationPanels'
import { DEFAULT_QUADRANT_GUIDE_PARAMS } from '../defaults'
import type { ScatterPlotExtendContext, ScatterPlotPluginParams, ScatterPlotQuadrantGuideParams } from '../types'

const threshold = { toBe: 'number | "auto"', test: (v: unknown) => v === 'auto' || Number.isFinite(v) }

export const QuadrantGuide = defineSVGLayer<ScatterPlotExtendContext, ScatterPlotPluginParams, ScatterPlotQuadrantGuideParams>({
  name: 'QuadrantGuide', defaultParams: DEFAULT_QUADRANT_GUIDE_PARAMS, initShow: false, layerIndex: LAYER_INDEX_OF_BG,
  validator: p => validateObject(p, {
    xValue: threshold, yValue: threshold,
    titles: { toBe: '[string, string, string, string]', test: v => Array.isArray(v) && v.length === 4 && v.every(t => typeof t === 'string') }
  }),
  setup: ({ svgG, context, layerParams$ }) => {
    const destroy$ = new Subject<void>()
    combineLatest({ panels: annotationPanels(context), params: layerParams$, theme: context.theme$, fontSize: context.fontSizePx$ })
      .pipe(debounceTime(0), takeUntil(destroy$)).subscribe(({ panels, params, theme, fontSize }) => {
        const colors = resolveThemeColors(theme)
        panelViewports(svgG, panels.filter(p => p.points.length)).each(function(panel) {
          const { points, width, height } = panel
          const xs = extent(points, p => p.x), ys = extent(points, p => p.y)
          if (xs[0] === undefined || ys[0] === undefined) return
          const x = panel.xScale(params.xValue === 'auto' ? (xs[0] + xs[1]) / 2 : params.xValue)
          const y = panel.yScale(params.yValue === 'auto' ? (ys[0] + ys[1]) / 2 : params.yValue)
          const edgesX = [0, Math.max(0, Math.min(width, x)), width]
          const edgesY = [0, Math.max(0, Math.min(height, y)), height]
          const quadrants = params.titles.map((title, i) => {
            const col = i % 2, row = Math.floor(i / 2)
            return { title, i, x: edgesX[col], y: edgesY[row], w: edgesX[col + 1] - edgesX[col], h: edgesY[row + 1] - edgesY[row] }
          })
          const svg = select(this)
          svg.selectAll('rect').data(quadrants).join('rect')
            .attr('x', d => d.x).attr('y', d => d.y).attr('width', d => d.w).attr('height', d => d.h)
            .attr('fill', d => colors.data[d.i % colors.data.length]).attr('fill-opacity', 0.09)
          svg.selectAll('path').data([0]).join('path').attr('d', `M${x},0V${height}M0,${y}H${width}`)
            .attr('fill', 'none').attr('stroke', colors.secondary).attr('stroke-dasharray', '4 3')
          svg.selectAll('text').data(quadrants.filter(d => d.w >= fontSize * 2 && d.h >= fontSize * 2)).join('text')
            .attr('x', d => d.i % 2 ? d.x + d.w - 6 : d.x + 6)
            .attr('y', d => d.i < 2 ? d.y + fontSize + 3 : d.y + d.h - 6)
            .attr('text-anchor', d => d.i % 2 ? 'end' : 'start')
            .attr('fill', colors.primary).attr('font-size', fontSize).text(d => d.title)
        })
      })
    return () => destroy$.next()
  }
})
