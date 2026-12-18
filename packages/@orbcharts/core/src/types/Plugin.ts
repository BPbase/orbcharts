import { Observable, Subject } from 'rxjs'
import type {
  DeepPartial,
  LayerEntity,
  ChartContext,
  ExtendableContext
} from './index'
import { ValidatorResult } from '../types/Validator'


// plugin 會隨操作（show/hide/updateParams 等）變動的狀態
export interface PluginStateInfo {
  // 目前顯示中的 layer 名稱
  shownLayers: string[]
  /** Whether any declared data layer is currently visible. */
  hasVisibleDataLayer?: boolean
  // 目前的參數（同 plugin.getParams()：plugin 參數與各 layer 參數）
  params: Record<string, any>
  // plugin 執行期主動公開的狀態（由 setup 中的 updateShared() 寫入），供同一張圖的其他 plugin 讀取
  shared: Record<string, unknown>
  // 各 layer 的繪圖元素類型（layer 名稱 → 'svg' | 'canvas'）
  layerElementTypes: Record<string, 'svg' | 'canvas'>
}

// context.plugins$ 中每個 plugin 的資訊——讓 plugin 能取得同一張圖中其他 plugin 的資訊
export interface PluginInfo extends PluginStateInfo {
  id: string
  name: string
  // plugin 的預設繪圖元素類型（layer 未另外宣告時使用）；各 layer 實際的類型見 layerElementTypes
  elementType: 'svg' | 'canvas'
}

// export interface PluginSetupProps<ExtendContext extends ExtendableContext, PluginParams extends Record<string, any>> {
//   context: ChartContext<ExtendContext>
//   svg: SVGElement
//   canvas: HTMLCanvasElement
//   pluginParams$: Observable<PluginParams>
// }

// export interface SVGPluginSetupProps<ExtendContext extends ExtendableContext, PluginParams extends Record<string, any>> {
//   context: ChartContext<ExtendContext>
//   svgG: SVGGElement
//   pluginParams$: Observable<PluginParams>
// }

// export interface CanvasPluginSetupProps<ExtendContext extends ExtendableContext, PluginParams extends Record<string, any>> {
//   context: ChartContext<ExtendContext>
//   canvas: HTMLCanvasElement
//   pluginParams$: Observable<PluginParams>
// }

// export type PluginSetupProps<ElementType extends 'svg' | 'canvas', ExtendContext extends ExtendableContext, PluginParams extends Record<string, any>> =
//   ElementType extends 'svg' ? SVGPluginSetupProps<ExtendContext, PluginParams> :
//   ElementType extends 'canvas' ? CanvasPluginSetupProps<ExtendContext, PluginParams> :
//   never

export interface PluginSetupProps<ExtendContext extends ExtendableContext, PluginParams extends Record<string, any>> {
  context: ChartContext<ExtendContext>
  pluginParams$: Observable<PluginParams>
  /** Plot setup can report whether the current selection matches any visible mark.
   * definePlotPlugin tracks the live hover separately from this local result. */
  highlightMatches$?: Observable<boolean>
  /** SVG group containing each enabled layer, including Canvas layers. */
  layerGroups?: ReadonlyArray<{ element: SVGElement; layerIndex: number; layerName: string }>
  /**
   * 公開此 plugin 執行期的狀態（淺層合併），會出現在 context.plugins$ 中該 plugin 的 `shared` 欄位，
   * 讓同一張圖的其他 plugin 能讀取（例如 GridPlot 公開軸所需的留白，讓多個 GridPlot 對齊）。
   * 公開的值應為可序列化的純資料，且不應依賴讀取其他 plugin 的 shared 後算出的結果，以免互相觸發。
   */
  updateShared: (patch: Record<string, unknown>) => void
}

export interface DefinePluginConfig<ExtendContext extends ExtendableContext, PluginParams extends Record<string, any>, AllLayerParams extends Record<string, any>>{
  name: string
  defaultParams?: PluginParams
  validator?: (params: DeepPartial<PluginParams> & DeepPartial<AllLayerParams>) => ValidatorResult
    // { valid: boolean; errors?: string[] }
  /** Layers that draw dataset marks and contribute their dataset to an automatic legend. */
  dataLayers?: readonly (keyof AllLayerParams & string)[]
  // Layer 建構子陣列——由 createPlugin 在「每個 plugin 實例」建立時各自實例化。
  // （Layer 內部狀態（enableProps$ 等）不可跨 plugin 實例共用，否則同頁多個
  //   plugin 實例會互搶 layer，造成部分圖表不繪製）
  layers?: (new () => LayerEntity<ExtendContext, PluginParams, AllLayerParams[keyof AllLayerParams]>)[]
  // extendContext?: (context: Readonly<ChartContext>) => ExtendContext
  setup?: (props: PluginSetupProps<ExtendContext, PluginParams>) => () => void
  /**
   * 決定「同時支援 svg 與 canvas 的 layer」（以 defineLayer 定義）要使用哪一種繪圖類型。
   * 由 plugin 自行決定依據哪個參數（例如 GridPlot 的 graphicRenderer），core 不保留參數名稱。
   * 參數改變時，只有繪圖類型改變的 layer 會重建；回傳 undefined 時使用 plugin 的預設類型。
   */
  layerRenderer?: (pluginParams: PluginParams) => 'svg' | 'canvas' | undefined
}

// export interface CreatePlugin<PluginParams> {
//   (config: DefinePluginConfig<PluginParams>): PluginEntity<PluginParams>
// }


export interface PluginEntity<ElementType extends 'svg' | 'canvas', PluginParams extends Record<string, any>, AllLayerParams extends Record<string, any>> {
  readonly _name: string
  readonly _elementType: ElementType
  // 狀態變更串流（shownLayers、params），由 chart 彙整成 context.plugins$
  readonly _info$: Observable<PluginStateInfo>
  _getId: () => string
  _setId: (id: string) => void
  _injectContext(context: ChartContext<{}>): void
  // layer visibility controls
  show(names: (keyof AllLayerParams) | (keyof AllLayerParams)[]): void
  showOnly(names: (keyof AllLayerParams) | (keyof AllLayerParams)[]): void
  showAll(): void
  hide(names: (keyof AllLayerParams) | (keyof AllLayerParams)[]): void
  hideAll(): void
  toggle(names: (keyof AllLayerParams) | (keyof AllLayerParams)[]): void
  getShownLayerNames(): (keyof AllLayerParams)[]
  // layer params
  // setLayers(partial: DeepPartial<PluginParams>): void // deep-merge with default
  updateParams(patch: DeepPartial<PluginParams | AllLayerParams>): void // deep-merge with previous
  forceReplaceParams(full: PluginParams | AllLayerParams): void // replace（特殊需求，可節省效能）
  getParams(): Readonly<PluginParams | AllLayerParams>
  // layer<LayerName extends keyof PluginParams>(name: LayerName): {
  //   // set(partial: DeepPartial<PluginParams[LayerName]>): void // deep-merge with default 該 layer 的 params
  //   update(patch: DeepPartial<PluginParams[LayerName]>): void // deep-merge with previous 該 layer 的 params
  //   replace(full: PluginParams[LayerName]): void // replace（特殊需求，可節省效能）
  //   show(): void
  //   hide(): void
  //   toggle(): void
  // }

  destroy(): void

  // outputs (observables)
  // layers$: Observable<LayersConfig> // 各 layer 的有效參數（合併後）
  // visibleLayerNames$: Observable<string[]> // 目前可見的 layer 清單（原 show$）
  // event$: Observable<{ data: EventData; event: Event }> // 互動事件
}


