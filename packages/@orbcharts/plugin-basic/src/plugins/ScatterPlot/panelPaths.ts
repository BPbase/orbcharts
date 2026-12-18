import { createSegmentHighlight } from '../../baseLayers/segmentHighlight'
import type { HighlightSelection, GraphicStyles } from '../../types/PluginParams'
import { select } from 'd3'
import { combineLatest, debounceTime, Subject, takeUntil } from 'rxjs'
import { prepareCanvasContext, type LayerSetupProps, type Theme } from '@orbcharts/core'
import { annotationPanels, panelViewports, type AnnotationPanel } from './annotationPanels'
import type { ScatterPlotExtendContext, ScatterPlotPluginParams } from './types'

interface PanelPath {
  members?: { id: string }[]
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
    let draw = () => {}
    const motion = createSegmentHighlight(() => draw())
    let selection: HighlightSelection = { ids: new Set(), directId: null }
    let styles: GraphicStyles | undefined
    let segments: { id: string }[][] = []
    function update() {
      if (styles && segments.length) motion.update(segments, selection, styles)
      else draw()
    }
    combineLatest([context.highlightState$, props.pluginParams$]).pipe(takeUntil(destroy$))
      .subscribe(([state, plugin]) => {
        selection = state
        styles = plugin.styles
        if (segments.length) update()
      })
    const opacity = (item: PanelPath) => item.members ? motion.opacity(item.members, item.opacity) : item.opacity
    const width = (item: PanelPath) => item.members ? motion.width(item.members, item.strokeWidth ?? 0) : item.strokeWidth ?? 0
    combineLatest({ panels: annotationPanels(context), params: props.layerParams$, theme: context.theme$, size: context.size$ })
      .pipe(debounceTime(0), takeUntil(destroy$)).subscribe(({ panels, params, theme, size }) => {
        const items = panels.map(panel => paths(panel, params, theme))
        segments = items.flatMap(list => list.flatMap(item => item.members ? [item.members] : []))
        if ('svgG' in props) {
          const viewports = panelViewports(props.svgG, panels)
          viewports.each(function(_, i) {
            select(this).selectAll('path').data(items[i]).join('path')
              .attr('d', d => d.path).attr('opacity', d => d.opacity)
              .attr('fill', d => d.strokeWidth == null ? d.color : 'none')
              .attr('stroke', d => d.strokeWidth == null ? 'none' : d.color)
              .attr('stroke-width', d => d.strokeWidth ?? 0)
          })
          const marks = viewports.selectAll<SVGPathElement, PanelPath>('path')
          draw = () => { marks.attr('opacity', opacity).attr('stroke-width', width) }
          update()
          return
        }
        const canvas = props.canvas
        const geometry = items.map(list => list.map(item => ({ item, path: new Path2D(item.path) })))
        draw = () => {
          const ctx = prepareCanvasContext(canvas, size)
          if (!ctx) return
          for (const [i, panel] of panels.entries()) {
            ctx.save()
            ctx.translate(panel.left, panel.top)
            ctx.beginPath()
            ctx.rect(0, 0, panel.width, panel.height)
            ctx.clip()
            for (const { item, path } of geometry[i]) {
              if (item.color === 'none') continue
              ctx.globalAlpha = opacity(item)
              if (item.strokeWidth == null) {
                ctx.fillStyle = item.color
                ctx.fill(path)
              } else if (item.strokeWidth > 0) {
                ctx.strokeStyle = item.color
                ctx.lineWidth = width(item)
                ctx.stroke(path)
              }
            }
            ctx.restore()
          }
        }
        update()
      })
    return () => { destroy$.next(); motion.stop() }
  }
}
