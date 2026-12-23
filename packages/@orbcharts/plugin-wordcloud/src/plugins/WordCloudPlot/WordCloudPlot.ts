import { legendLayers, reportLegendKeys } from '../../../../../shared/legendSymbols'
import { Subject } from 'rxjs'
import { VISIBLE_SERIES_RULE } from '../../../../../shared/visibleSeries'
import { MOTION_VALIDATOR_RULES } from '../../../../../shared/motion'
import { definePlotPlugin, validateObject } from '@orbcharts/core'
import { DEFAULT_WORD_CLOUD_PLOT_PLUGIN_PARAMS } from './defaults'
import type { WordCloudPlotPluginParams, WordCloudPlotAllLayerParams } from './types'
import { Words, type WordCloudContext } from './layers/Words'

const legend = /* @__PURE__ */ legendLayers({ Words: 'rect' })

export const WordCloudPlot = definePlotPlugin<WordCloudContext, WordCloudPlotPluginParams, WordCloudPlotAllLayerParams>({
  name: 'WordCloudPlot',
  dataLayers: legend.dataLayers,
  layers: [Words],
  layerRenderer: params => params.graphicRenderer,
  defaultParams: DEFAULT_WORD_CLOUD_PLOT_PLUGIN_PARAMS,
  setup: props => {
    legend.publish(props.updateShared)
    const matches$ = new Subject<boolean>()
    props.highlightMatches$ = matches$
    props.context = { ...props.context, reportLegendRows: rows => reportLegendKeys(props.updateShared, rows, true), reportWordMatch: matches => matches$.next(matches) }
    return () => matches$.complete()
  },
  validator: (p) => {
    const result = validateObject(p, {
      datasetIndex: { toBe: '非負整數', test: v => Number.isInteger(v) && v >= 0 },
      visibleSeries: VISIBLE_SERIES_RULE,
      visibleFilter: { toBeTypes: ['Function'] },
      graphicRenderer: { toBe: 'svg | canvas', test: v => v === 'svg' || v === 'canvas' },
      styles: { toBeTypes: ['object'] }
    })
    if (result.status === 'error' || !p.styles) return result
    return validateObject(p.styles, {
      ...MOTION_VALIDATOR_RULES,
      unhighlightedOpacity: { toBe: '0–1', test: v => Number.isFinite(v) && v >= 0 && v <= 1 }
    })
  }
})
