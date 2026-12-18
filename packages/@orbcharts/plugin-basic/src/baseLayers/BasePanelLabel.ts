import { truncateLabel } from '../utils/truncateLabel'
import { select } from 'd3'
import { combineLatest, type Observable } from 'rxjs'
import { defineSVGLayer, validateObject, type ExtendableContext } from '@orbcharts/core'
import { LAYER_INDEX_OF_LABEL } from '../const/layerIndex'
import { getDatumColor } from '../utils/orbchartsUtils'
import type { PanelHeading, PanelLabelParams } from '../utils/panel/grouping'

export function createPanelLabel<C extends ExtendableContext & { fontSizePx$: Observable<number> }, P extends object>(
  headings: (context: C, params$: Observable<P>) => Observable<PanelHeading[]>
) {
  return defineSVGLayer<C, P, PanelLabelParams>({
    name: 'PanelLabel',
    layerIndex: LAYER_INDEX_OF_LABEL,
    initShow: false,
    defaultParams: { labelColorType: 'primary' },
    validator: params => validateObject(params, { labelColorType: { toBeOption: 'ColorType' } }),
    setup: ({ svgG, context, layerParams$, pluginParams$ }) => {
      const subscription = combineLatest({
        labels: headings(context, pluginParams$), font: context.fontSizePx$, theme: context.theme$, params: layerParams$
      }).subscribe(({ labels, font, theme, params }) => {
        select(svgG).selectAll<SVGTextElement, PanelHeading>('text').data(labels, d => d.key).join('text')
          .attr('x', d => d.x).attr('y', d => d.y)
          .attr('text-anchor', 'middle').attr('dominant-baseline', 'central').attr('font-size', font).attr('font-weight', 'bold')
          .attr('fill', d => getDatumColor({ datum: d.datum, colorType: params.labelColorType, theme }))
          .attr('pointer-events', 'none').attr('aria-label', d => d.title)
          .each(function (d) {
            this.textContent = d.maxWidth == null ? d.title : truncateLabel(d.title, d.maxWidth, text => {
              this.textContent = text
              return this.getComputedTextLength()
            })
          })
      })
      return () => subscription.unsubscribe()
    }
  })
}
