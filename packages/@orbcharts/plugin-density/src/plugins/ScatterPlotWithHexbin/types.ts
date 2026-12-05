import type { ScatterPlotAllLayerParams, ScatterPlotPluginParams } from '@orbcharts/plugin-basic'

export type ScatterPlotWithHexbinPluginParams = ScatterPlotPluginParams

export interface HexbinParams {
  /** 六角箱中心到頂點的距離（CSS px），需為有限正數。放大時以相同像素半徑重新分箱。 */
  radius: number
  /** Tooltip 與事件資料中顯示的計數欄名，預設 auto 依圖表語系顯示：中文為「筆數」，其他為 Count。傳入文字可覆寫欄名。 */
  countLabel: string
}

export interface ScatterPlotWithHexbinAllLayerParams extends ScatterPlotAllLayerParams {
  Hexbin: HexbinParams
}
