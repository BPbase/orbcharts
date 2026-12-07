import type { Observable } from 'rxjs'
import type { DeepPartial, DefinePluginConfig, PluginEntity, PluginStateInfo, ChartContext, ExtendableContext } from './types'
import { createPlugin } from './plugin/createPlugin'

export const defineCanvasPlugin = <
  ExtendContext extends ExtendableContext,
  PluginParams extends Record<string, any>,
  AllLayerParams extends Record<string, any>,
>(config: DefinePluginConfig<ExtendContext, PluginParams, AllLayerParams>) => {
  return class Plugin implements PluginEntity<'canvas', PluginParams, AllLayerParams> {
    declare _name: string
    declare _elementType: 'canvas'
    declare _getId: () => string
    declare _setId: (id: string) => void
    declare _injectContext: (context: ChartContext<{}>) => void
    declare _info$: Observable<PluginStateInfo>
    declare show: (names: (keyof AllLayerParams) | (keyof AllLayerParams)[]) => void
    declare showOnly: (names: (keyof AllLayerParams) | (keyof AllLayerParams)[]) => void
    declare showAll: () => void
    declare hide: (names: (keyof AllLayerParams) | (keyof AllLayerParams)[]) => void
    declare hideAll: () => void
    declare toggle: (names: (keyof AllLayerParams) | (keyof AllLayerParams)[]) => void
    // setLayers: (partial: DeepPartial<PluginParams>) => void
    declare getShownLayerNames: () => (keyof AllLayerParams)[]
    declare updateParams: (patch: DeepPartial<PluginParams | AllLayerParams>) => void
    declare forceReplaceParams: (full: PluginParams | AllLayerParams) => void
    declare getParams: () => Readonly<PluginParams | AllLayerParams>
    // layer: <LayerName extends keyof PluginParams>(name: LayerName) => {
    //   // set: (partial: DeepPartial<PluginParams[LayerName]>) => void
    //   update: (patch: DeepPartial<PluginParams[LayerName]>) => void
    //   replace: (full: PluginParams[LayerName]) => void
    //   show: () => void
    //   hide: () => void
    //   toggle: () => void
    // }
    declare destroy: () => void
    constructor (params?: DeepPartial<PluginParams | AllLayerParams>) {
      return createPlugin('canvas', config, params)
    }
  }
}