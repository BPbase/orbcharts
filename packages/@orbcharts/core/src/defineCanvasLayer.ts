import type { ChartContext, DefineLayerConfig, LayerEntity, ExtendableContext, LayerEnableProps } from "./types"
import { createLayer } from "./layer/createLayer"

export const defineCanvasLayer = <
  ExtendContext extends ExtendableContext,
  PluginParams extends Record<string, any>,
  LayerParams extends Record<string, any>,
>(config: DefineLayerConfig<'canvas', ExtendContext, PluginParams, LayerParams>) => {
  return class Layer implements LayerEntity<ExtendContext, PluginParams, LayerParams> {
    declare _name: string
    declare _elementType: 'svg' | 'canvas'
    declare _elementTypes: ('svg' | 'canvas')[]
    declare _defaultParams: LayerParams
    declare _layerIndex: number
    declare _initShow: boolean
    declare _enable: (enableProps: LayerEnableProps<'canvas', ExtendContext, PluginParams, LayerParams>) => void
    declare _disable: () => void
    declare _updateParams: (params: Partial<LayerParams>) => void
    declare _forceReplaceParams: (params: LayerParams) => void
    declare _getParams: () => Readonly<LayerParams>
    declare _destroy: () => void
    constructor () {
      return createLayer<ExtendContext, PluginParams, LayerParams>('canvas', config)
    }
  }
}