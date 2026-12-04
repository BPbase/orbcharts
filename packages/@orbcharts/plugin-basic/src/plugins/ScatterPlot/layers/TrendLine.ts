import { select } from 'd3'
import { combineLatest, debounceTime, map, Subject, takeUntil } from 'rxjs'
import { defineLayer, prepareCanvasContext, validateObject } from '@orbcharts/core'
import type { LayerSetupProps } from '@orbcharts/core'
import { getColor } from '../../../utils/orbchartsUtils'
import { LAYER_INDEX_OF_GRAPHIC_GROUND } from '../../../const/layerIndex'
import { annotationPanels, panelViewports } from '../annotationPanels'
import { linearRegression } from '../linearRegression'
import { DEFAULT_TREND_LINE_PARAMS } from '../defaults'
import type { ScatterPlotExtendContext, ScatterPlotPluginParams, ScatterPlotTrendLineParams } from '../types'

function setup(props: LayerSetupProps<'svg' | 'canvas', ScatterPlotExtendContext, ScatterPlotPluginParams, ScatterPlotTrendLineParams>) {
  const { context } = props
  const destroy$ = new Subject<void>()
  const panels$ = annotationPanels(context).pipe(map(panels => panels.map(panel => {
    const fit = linearRegression(panel.points)
    const line = fit && { x1: panel.xScale(fit.x1), y1: panel.yScale(fit.y1), x2: panel.xScale(fit.x2), y2: panel.yScale(fit.y2) }
    return { ...panel, line }
  })))
  combineLatest({ panels: panels$, theme: context.theme$, size: context.size$, params: props.layerParams$ })
    .pipe(debounceTime(0), takeUntil(destroy$)).subscribe(({ panels, theme, size, params }) => {
      const color = getColor(params.lineColorType, theme)
      if ('svgG' in props) {
        panelViewports(props.svgG, panels).each(function(_, i) {
          const line = panels[i].line
          select(this).selectAll('line').data(line ? [line] : []).join('line')
            .attr('x1', d => d.x1).attr('y1', d => d.y1).attr('x2', d => d.x2).attr('y2', d => d.y2)
            .attr('stroke', color).attr('stroke-width', params.strokeWidth)
        })
      } else {
        const ctx = prepareCanvasContext(props.canvas, size)
        if (!ctx || color === 'none' || !params.strokeWidth) return
        for (const { left, top, width, height, line } of panels) {
          if (!line) continue
          ctx.save()
          ctx.translate(left, top)
          ctx.beginPath()
          ctx.rect(0, 0, width, height)
          ctx.clip()
          ctx.beginPath()
          ctx.moveTo(line.x1, line.y1)
          ctx.lineTo(line.x2, line.y2)
          ctx.strokeStyle = color
          ctx.lineWidth = params.strokeWidth
          ctx.stroke()
          ctx.restore()
        }
      }
    })
  return () => destroy$.next()
}

// 迴歸線代表整個面板，事件由原始資料點負責。
export const TrendLine = defineLayer<ScatterPlotExtendContext, ScatterPlotPluginParams, ScatterPlotTrendLineParams>({
  name: 'TrendLine', defaultParams: DEFAULT_TREND_LINE_PARAMS, initShow: false, layerIndex: LAYER_INDEX_OF_GRAPHIC_GROUND,
  validator: p => validateObject(p, {
    lineColorType: { toBeOption: 'ColorType' },
    strokeWidth: { toBe: 'non-negative number', test: v => Number.isFinite(v) && v >= 0 }
  }),
  setup: { svg: setup, canvas: setup }
})
