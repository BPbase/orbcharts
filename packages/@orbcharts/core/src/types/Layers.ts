import type { Observable } from 'rxjs'
import type { DeepPartial, ChartContext, ExtendableContext, ValidatorResult } from './index'

// export type LayerParamsBase<LayerName extends string> = {
//   [K in LayerName]: unknown
// }


// export type LayerParams<LayerName extends string, Params = any> = Record<LayerName, Params>

// export interface LayerContext<ExtendContext extends ExtendableContext = {}> {
//   svgSelection: d3.Selection<SVGGElement, unknown, HTMLElement, any>
//   canvasSelection: d3.Selection<HTMLCanvasElement, unknown, HTMLElement, any>
//   name: string
//   context: ChartContext<ExtendContext>
// }

// export type LayerContext<ExtendContext, LayerParams extends Record<string, any> = Record<string, any>> = ChartContext<ExtendContext> & {
//   layerParams$: Observable<LayerParams>
// }

export interface LayerInfo {
  pluginId: string
  pluginName: string
  layerName: string
  layerIndex: number
  // layer 的繪圖元素類型（未指定時沿用 _updateLayerElements 傳入的 elementType）
  elementType?: 'svg' | 'canvas'
}

export interface SVGLayerEnableProps<ExtendContext extends ExtendableContext, PluginParams, LayerParams> {
  context: ChartContext<ExtendContext>
  svgG: SVGGElement
  // canvas: HTMLCanvasElement
  pluginParams$: Observable<PluginParams>
  /** @deprecated 建構參數已於 plugin 建立時寫入 layer 參數，此欄位不再使用 */
  initLayerParams?: DeepPartial<LayerParams>
}

export interface CanvasLayerEnableProps<ExtendContext extends ExtendableContext, PluginParams, LayerParams> {
  context: ChartContext<ExtendContext>
  // svgG: SVGGElement
  canvas: HTMLCanvasElement
  pluginParams$: Observable<PluginParams>
  /** @deprecated 建構參數已於 plugin 建立時寫入 layer 參數，此欄位不再使用 */
  initLayerParams?: DeepPartial<LayerParams>
}

export type LayerEnableProps<ElementType extends 'svg' | 'canvas', ExtendContext extends ExtendableContext, PluginParams, LayerParams> =
  ElementType extends 'svg' ? SVGLayerEnableProps<ExtendContext, PluginParams, LayerParams> :
  ElementType extends 'canvas' ? CanvasLayerEnableProps<ExtendContext, PluginParams, LayerParams> :
  never

export interface SVGLayerSetupProps<ExtendContext extends ExtendableContext, PluginParams, LayerParams> {
  context: ChartContext<ExtendContext>
  svgG: SVGGElement
  // canvas: HTMLCanvasElement
  pluginParams$: Observable<PluginParams>
  layerParams$: Observable<LayerParams>
}

export interface CanvasLayerSetupProps<ExtendContext extends ExtendableContext, PluginParams, LayerParams> {
  context: ChartContext<ExtendContext>
  // svgG: SVGGElement
  canvas: HTMLCanvasElement
  pluginParams$: Observable<PluginParams>
  layerParams$: Observable<LayerParams>
}

export type LayerSetupProps<ElementType extends 'svg' | 'canvas', ExtendContext extends ExtendableContext, PluginParams, LayerParams> =
  ElementType extends 'svg' ? SVGLayerSetupProps<ExtendContext, PluginParams, LayerParams> :
  ElementType extends 'canvas' ? CanvasLayerSetupProps<ExtendContext, PluginParams, LayerParams> :
  never

export interface DefineLayerConfig<ElementType extends 'svg' | 'canvas', ExtendContext extends ExtendableContext, PluginParams extends Record<string, any>, LayerParams extends Record<string, any>> {
  name: string
  defaultParams: LayerParams
  layerIndex: number
  initShow: boolean
  /** Keep the active setup on Layer parameter changes and handle updates through layerParams$. Defaults to false. */
  reuseSetupOnParamsChange?: boolean
  validator?: (params: DeepPartial<LayerParams>) => ValidatorResult
  setup: (setupProps: LayerSetupProps<ElementType, ExtendContext, PluginParams, LayerParams>) => () => void
}

// 依繪圖類型分別提供的 setup（同一個 layer 可同時支援 svg 與 canvas）
export interface LayerSetups<ExtendContext extends ExtendableContext, PluginParams, LayerParams> {
  svg?: (setupProps: SVGLayerSetupProps<ExtendContext, PluginParams, LayerParams>) => () => void
  canvas?: (setupProps: CanvasLayerSetupProps<ExtendContext, PluginParams, LayerParams>) => () => void
}

// defineLayer 的設定：setup 依繪圖類型分別提供，實際使用哪一種由 plugin 的 layerRenderer 決定
export interface DefineMultiRendererLayerConfig<ExtendContext extends ExtendableContext, PluginParams extends Record<string, any>, LayerParams extends Record<string, any>> {
  name: string
  defaultParams: LayerParams
  layerIndex: number
  initShow: boolean
  /** Keep the active setup on Layer parameter changes and handle updates through layerParams$. Defaults to false. */
  reuseSetupOnParamsChange?: boolean
  validator?: (params: DeepPartial<LayerParams>) => ValidatorResult
  setup: LayerSetups<ExtendContext, PluginParams, LayerParams>
}

export interface LayerEntity<ExtendContext extends ExtendableContext, PluginParams, LayerParams> {
  readonly _name: string
  // layer 的預設繪圖元素類型（由 defineSVGLayer / defineCanvasLayer 決定；defineLayer 為支援的第一種）；
  // 同一個 plugin 可混用 svg 與 canvas layer
  readonly _elementType: 'svg' | 'canvas'
  // layer 支援的繪圖元素類型（defineLayer 可同時支援兩種，由 plugin 的 layerRenderer 選擇）
  readonly _elementTypes: ('svg' | 'canvas')[]
  readonly _defaultParams: LayerParams
  readonly _layerIndex: number
  readonly _initShow: boolean
  // _enable(el: { svg: SVGSVGElement; canvas: HTMLCanvasElement }, context: ChartContext<ExtendContext>): void
  _enable(enableProps: LayerEnableProps<'svg' | 'canvas', ExtendContext, PluginParams, LayerParams>): void
  _disable(): void
  // _setParams(params: DeepPartial<LayerParams>): void
  _updateParams(params: DeepPartial<LayerParams>): void
  _forceReplaceParams(params: LayerParams): void
  _getParams: () => LayerParams
  _destroy(): void
}