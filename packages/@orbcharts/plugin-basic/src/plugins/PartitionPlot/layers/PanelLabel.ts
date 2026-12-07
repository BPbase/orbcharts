import { select } from 'd3'
import { combineLatest, debounceTime } from 'rxjs'
import { defineSVGLayer, validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_LABEL } from '../../../const/layerIndex'
import { getDatumColor } from '../../../utils/orbchartsUtils'
import { panelMode, panelTitle } from '../contextObservables'
import type { PartitionPlotExtendContext, PartitionPlotPluginParams, PartitionPlotPanelLabelParams } from '../types'

export const PanelLabel = defineSVGLayer<PartitionPlotExtendContext, PartitionPlotPluginParams, PartitionPlotPanelLabelParams>({
  name: 'PanelLabel',
  layerIndex: LAYER_INDEX_OF_LABEL,
  initShow: false,
  defaultParams: { labelColorType: 'primary' },
  validator: params => validateObject(params, { labelColorType: { toBeOption: 'ColorType' } }),
  setup: ({ svgG, context, layerParams$, pluginParams$ }) => {
    const subscription = combineLatest({
      boxes: context.panelBoxes$, panels: context.computedSortedData$, layout: context.layout$,
      font: context.fontSizePx$, theme: context.theme$, params: layerParams$, plugin: pluginParams$
    }).pipe(debounceTime(0)).subscribe(({ boxes, panels, layout, font, theme, params, plugin }) => {
      const mode = panelMode(plugin)
      const titles = panels.flatMap(([datum], i) => datum && boxes[i] && mode !== 'none'
        ? [{ datum, box: boxes[i], title: panelTitle(datum, mode) }] : [])
      select(svgG).attr('transform', `translate(${layout.left},${layout.top})`)
        .selectAll<SVGTextElement, typeof titles[number]>('text').data(titles).join('text')
        .attr('x', d => d.box.centerX).attr('y', d => d.box.startY + Math.min(font, d.box.height / 2))
        .attr('text-anchor', 'middle').attr('font-size', font).attr('font-weight', 'bold')
        .attr('fill', d => getDatumColor({ datum: d.datum, colorType: params.labelColorType, theme }))
        .attr('pointer-events', 'none').text(d => d.title)
    })
    return () => subscription.unsubscribe()
  }
})
