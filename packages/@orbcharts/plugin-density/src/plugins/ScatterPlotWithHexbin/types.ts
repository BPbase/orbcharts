import type { ScatterPlotAllLayerParams, ScatterPlotPluginParams } from '@orbcharts/plugin-basic'

export type ScatterPlotWithHexbinPluginParams = ScatterPlotPluginParams

export interface HexbinParams {
  /** 六角箱中心到頂點的距離（CSS px），需為有限正數。放大時以相同像素半徑重新分箱。 */
  radius: number
}

export interface ScatterPlotWithHexbinAllLayerParams extends ScatterPlotAllLayerParams {
  Hexbin: HexbinParams
}
