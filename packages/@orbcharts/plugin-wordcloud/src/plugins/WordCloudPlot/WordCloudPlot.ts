import { MOTION_VALIDATOR_RULES } from '../../../../../shared/motion'
import { definePlotPlugin, validateObject } from '@orbcharts/core'
import { DEFAULT_WORD_CLOUD_PLOT_PLUGIN_PARAMS } from './defaults'
import type { WordCloudPlotPluginParams, WordCloudPlotAllLayerParams } from './types'
import { Words } from './layers/Words'

export const WordCloudPlot = definePlotPlugin<{}, WordCloudPlotPluginParams, WordCloudPlotAllLayerParams>({
  name: 'WordCloudPlot',
  dataLayers: ['Words'],
  layers: [Words],
  layerRenderer: params => params.graphicRenderer,
  defaultParams: DEFAULT_WORD_CLOUD_PLOT_PLUGIN_PARAMS,
  validator: (p: WordCloudPlotPluginParams) => {
    const result = validateObject(p, {
      datasetIndex: { toBe: '非負整數', test: v => Number.isInteger(v) && v >= 0 },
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
