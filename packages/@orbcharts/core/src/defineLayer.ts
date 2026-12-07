import type { DefineMultiRendererLayerConfig, LayerEntity, ExtendableContext, LayerEnableProps } from "./types"
import { createMultiRendererLayer } from "./layer/createLayer"

/**
 * 定義可同時支援 svg 與 canvas 的 layer：setup 依繪圖類型分別提供（{ svg, canvas }），
 * 實際使用哪一種由所屬 plugin 的 layerRenderer 決定（例如 GridPlot 的 graphicRenderer 參數；執行期間切換也會即時重建）。
 * 只提供其中一種時，等同 defineSVGLayer / defineCanvasLayer。
 */
export const defineLayer = <
  ExtendContext extends ExtendableContext,
  PluginParams extends Record<string, any>,
  LayerParams extends Record<string, any>,
>(config: DefineMultiRendererLayerConfig<ExtendContext, PluginParams, LayerParams>) => {
  return class Layer implements LayerEntity<ExtendContext, PluginParams, LayerParams> {
    declare _name: string
    declare _elementType: 'svg' | 'canvas'
    declare _elementTypes: ('svg' | 'canvas')[]
    declare _defaultParams: LayerParams
    declare _layerIndex: number
    declare _initShow: boolean
    declare _enable: (enableProps: LayerEnableProps<'svg' | 'canvas', ExtendContext, PluginParams, LayerParams>) => void
    declare _disable: () => void
    declare _updateParams: (params: Partial<LayerParams>) => void
    declare _forceReplaceParams: (params: LayerParams) => void
    declare _getParams: () => Readonly<LayerParams>
    declare _destroy: () => void
    constructor () {
      return createMultiRendererLayer<ExtendContext, PluginParams, LayerParams>(config)
    }
  }
}
