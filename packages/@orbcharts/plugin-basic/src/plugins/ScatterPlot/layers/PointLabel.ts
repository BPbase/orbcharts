import { highlightOpacity } from '../../../utils/highlightOpacity'
import { select } from 'd3'
import { combineLatest, debounceTime, Subject, takeUntil } from 'rxjs'
import { defineSVGLayer, validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_LABEL } from '../../../const/layerIndex'
import { measureTextWidth } from '../../../utils/commonUtils'
import { getDatumColor } from '../../../utils/orbchartsUtils'
import { annotationPanels, panelViewports } from '../annotationPanels'
import { layoutPointLabels } from '../labelLayout'
import { DEFAULT_POINT_LABEL_PARAMS } from '../defaults'
import type { ScatterPlotExtendContext, ScatterPlotPluginParams, ScatterPlotPointLabelParams } from '../types'

export const PointLabel = defineSVGLayer<ScatterPlotExtendContext, ScatterPlotPluginParams, ScatterPlotPointLabelParams>({
  name: 'PointLabel', defaultParams: DEFAULT_POINT_LABEL_PARAMS, initShow: false, layerIndex: LAYER_INDEX_OF_LABEL,
  validator: p => validateObject(p, { labelFn: { toBeTypes: ['Function'] }, labelColorType: { toBeOption: 'ColorType' } }),
  setup: ({ svgG, context, layerParams$, pluginParams$ }) => {
    const destroy$ = new Subject<void>()
    const rendered$ = new Subject<void>()
    combineLatest([rendered$, context.highlightState$, pluginParams$]).pipe(takeUntil(destroy$))
      .subscribe(([, { ids }, { styles }]) => {
        const labels = select(svgG).selectAll<SVGElement, { id: string }>('line, text')
        highlightOpacity(labels, !!ids.size, styles, d => !ids.size || ids.has(d.id) ? 1 : styles.unhighlightedOpacity)
      })
    combineLatest({ panels: annotationPanels(context), params: layerParams$, theme: context.theme$, fontSize: context.fontSizePx$ })
      .pipe(debounceTime(0), takeUntil(destroy$)).subscribe(({ panels, params, theme, fontSize }) => {
        panelViewports(svgG, panels).each(function(panel) {
          const anchors = panel.points.flatMap(({ x, y, datum }) => {
            const px = panel.xScale(x), py = panel.yScale(y)
            if (px < 0 || px > panel.width || py < 0 || py > panel.height) return []
            const text = params.labelFn(datum)
            if (!text) return []
            return [{ id: datum.id, text, px, py, width: measureTextWidth(text, fontSize),
              color: getDatumColor({ datum, colorType: params.labelColorType, theme }) }]
          })
          const labels = layoutPointLabels(anchors, panel.width, panel.height, fontSize)
          const svg = select(this)
          svg.selectAll('line').data(labels).join('line')
            .attr('x1', d => d.px).attr('y1', d => d.py)
            .attr('x2', d => Math.max(d.x - d.width / 2, Math.min(d.px, d.x + d.width / 2)))
            .attr('y2', d => d.y).attr('stroke', d => d.color).attr('stroke-opacity', 0.35)
          svg.selectAll('text').data(labels).join('text').attr('x', d => d.x).attr('y', d => d.y)
            .attr('text-anchor', 'middle').attr('dominant-baseline', 'central').attr('font-family', 'sans-serif')
            .attr('font-size', fontSize).attr('fill', d => d.color).text(d => d.text)
        })
        rendered$.next()
      })
    return () => destroy$.next()
  }
})
