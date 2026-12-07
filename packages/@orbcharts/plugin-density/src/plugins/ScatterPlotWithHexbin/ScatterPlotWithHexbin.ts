import { definePlotPlugin } from '@orbcharts/core'
import { scatterPlotConfig } from '@orbcharts/plugin-basic'
import type { ScatterPlotExtendContext, ScatterPlotPluginParams } from '@orbcharts/plugin-basic'
import { Hexbin } from './Hexbin'
import type { ScatterPlotWithHexbinAllLayerParams } from './types'

/** 加入可選 Hexbin 圖層的 ScatterPlot；既有圖層與座標系皆由 ScatterPlot 提供。 */
export const ScatterPlotWithHexbin = definePlotPlugin<
  ScatterPlotExtendContext, ScatterPlotPluginParams, ScatterPlotWithHexbinAllLayerParams
>({
  ...scatterPlotConfig,
  dataLayers: [...(scatterPlotConfig.dataLayers ?? []), 'Hexbin'],
  layers: [...(scatterPlotConfig.layers ?? []), Hexbin]
})
