import { select } from 'd3'
import { combineLatest, debounceTime, Subject, takeUntil } from 'rxjs'
import { prepareCanvasContext, type LayerSetupProps, type Theme } from '@orbcharts/core'
import { annotationPanels, panelViewports, type AnnotationPanel } from './annotationPanels'
import type { ScatterPlotExtendContext, ScatterPlotPluginParams } from './types'

interface PanelPath {
  path: string
  color: string
  opacity: number
  strokeWidth?: number
}

/** 在資料點下繪製共用路徑。面板裁切與路徑在兩種 renderer 完全相同，命中仍由資料點處理。 */
export function panelPathSetup<P>(paths: (panel: AnnotationPanel, params: P, theme: Theme) => PanelPath[]) {
  return (props: LayerSetupProps<'svg' | 'canvas', ScatterPlotExtendContext, ScatterPlotPluginParams, P>) => {
    const destroy$ = new Subject<void>()
    const { context } = props
    combineLatest({ panels: annotationPanels(context), params: props.layerParams$, theme: context.theme$, size: context.size$ })
      .pipe(debounceTime(0), takeUntil(destroy$)).subscribe(({ panels, params, theme, size }) => {
        if ('svgG' in props) {
          panelViewports(props.svgG, panels).each(function(panel) {
            select(this).selectAll('path').data(paths(panel, params, theme)).join('path')
              .attr('d', d => d.path).attr('opacity', d => d.opacity)
              .attr('fill', d => d.strokeWidth == null ? d.color : 'none')
              .attr('stroke', d => d.strokeWidth == null ? 'none' : d.color)
              .attr('stroke-width', d => d.strokeWidth ?? 0)
          })
          return
        }
        const ctx = prepareCanvasContext(props.canvas, size)
        if (!ctx) return
        for (const panel of panels) {
          ctx.save()
          ctx.translate(panel.left, panel.top)
          ctx.beginPath()
          ctx.rect(0, 0, panel.width, panel.height)
          ctx.clip()
          for (const item of paths(panel, params, theme)) {
            if (item.color === 'none') continue
            const path = new Path2D(item.path)
            ctx.globalAlpha = item.opacity
            if (item.strokeWidth == null) {
              ctx.fillStyle = item.color
              ctx.fill(path)
            } else if (item.strokeWidth > 0) {
              ctx.strokeStyle = item.color
              ctx.lineWidth = item.strokeWidth
              ctx.stroke(path)
            }
          }
          ctx.restore()
        }
      })
    return () => destroy$.next()
  }
}
