
import { Observable } from 'rxjs'
import type { ColorType, ModelDatumSeries, EventData } from '@orbcharts/core'
import type { GraphicStyles, Layout, Padding } from '../../types/PluginParams'
import { ComputedDatumSeries } from '../../types/ComputedData'
import type { Placement } from '../../types/Common'

// Legend 透過 updateShared() 公開、出現在 context.plugins$ 的 shared 內容
export interface LegendShared {
  // Legend 佔用圖表各邊的空間（依 placement 只會有一邊大於 0），圖表 Plugin 會據以加大留白避開 Legend
  occupiedPadding: Padding
}

// context
export interface LegendExtendContext {
  layout$: Observable<Layout>
  fontSizePx$: Observable<number>
  SeriesDataMap$: Observable<Map<string, ComputedDatumSeries[]>>
  CategoryDataMap$: Observable<Map<string, ComputedDatumSeries[]>>
  // Legend layer 回報佔用的空間（傳入 null 表示撤回）
  updateOccupiedPadding: (padding: Padding | null) => void
}

// plugin params
export interface LegendPluginParams {
  styles: GraphicStyles
  visibleFilter: (datum: ModelDatumSeries) => boolean | null
  sort: ((a: ModelDatumSeries, b: ModelDatumSeries) => number) | null
  // container: Container
  // separateSeries: boolean
  // separateName: boolean
  datasetIndex: number
}

// all layer params
export interface LegendAllLayerParams {
  Legend: LegendLegendParams
}

// -- layer params --

export interface LegendLegendParams {
  // position: 'top' | 'bottom' | 'left' | 'right'
  // justify: 'start' | 'center' | 'end'
  placement: Placement
  padding: number
  backgroundColorType: ColorType
  strokeColorType: ColorType
  gap: number
  listRectWidth: number
  listRectHeight: number
  listRectRadius: number
  textColorType: ColorType
}
