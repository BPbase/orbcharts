import { BehaviorSubject, combineLatest, debounceTime, map } from "rxjs"
import type {
  DefineLayerConfig,
  DefineMultiRendererLayerConfig,
  LayerSetups,
  LayerEntity,
  ExtendableContext,
  LayerEnableProps,
  CanvasLayerEnableProps,
  SVGLayerEnableProps
} from "../types"
import { initialLayerParams, mergeLayerParams } from "./explicitParams"
import { createOrbChartsErrorMessage, createValidatorErrorMessage, createValidatorWarningMessage } from "../utils"

export const createLayer = <
  ExtendContext extends ExtendableContext,
  PluginParams extends Record<string, any>,
  LayerParams extends Record<string, any>
>(elementType: 'canvas' | 'svg', config: DefineLayerConfig<'svg' | 'canvas', ExtendContext, PluginParams, LayerParams>): LayerEntity<ExtendContext, PluginParams, LayerParams> => {
  return createMultiRendererLayer<ExtendContext, PluginParams, LayerParams>({
    ...config,
    setup: { [elementType]: config.setup } as LayerSetups<ExtendContext, PluginParams, LayerParams>
  })
}

/**
 * 建立 layer：setup 依繪圖類型分別提供，enable 時依 plugin 提供的元素（svgG 或 canvas）選擇對應的 setup
 */
export const createMultiRendererLayer = <
  ExtendContext extends ExtendableContext,
  PluginParams extends Record<string, any>,
  LayerParams extends Record<string, any>
>(config: DefineMultiRendererLayerConfig<ExtendContext, PluginParams, LayerParams>): LayerEntity<ExtendContext, PluginParams, LayerParams> => {
  const elementTypes = (['svg', 'canvas'] as const).filter(type => !!config.setup[type])
  
  // let svgElement: SVGSVGElement | null = null
  // let canvasElement: HTMLCanvasElement | null = null

  const layerParams$ = new BehaviorSubject<LayerParams>(initialLayerParams(config.defaultParams))

  // let _context: ChartContext<ExtendContext> = {} as ChartContext<ExtendContext>
  let destroySetup = () => {}

  const enableProps$ = new BehaviorSubject<LayerEnableProps<'svg' | 'canvas', ExtendContext, PluginParams, LayerParams> | null>(null)

  const setupTrigger$ = config.reuseSetupOnParamsChange
    ? enableProps$
    : combineLatest([enableProps$, layerParams$]).pipe(map(([enabled]) => enabled))

  setupTrigger$.pipe(debounceTime(0)).subscribe(enabledProps => {
    if (!enabledProps) return
    destroySetup()
    // 依 plugin 提供的元素決定使用哪一種 setup
    const canvas = (enabledProps as CanvasLayerEnableProps<ExtendContext, PluginParams, LayerParams>).canvas
    if (canvas && config.setup.canvas) {
      destroySetup = config.setup.canvas({
        canvas,
        context: enabledProps.context,
        pluginParams$: enabledProps.pluginParams$,
        layerParams$: layerParams$.asObservable()
      })
    } else if (!canvas && config.setup.svg) {
      destroySetup = config.setup.svg({
        svgG: (enabledProps as SVGLayerEnableProps<ExtendContext, PluginParams, LayerParams>).svgG,
        context: enabledProps.context,
        pluginParams$: enabledProps.pluginParams$,
        layerParams$: layerParams$.asObservable()
      })
    } else {
      destroySetup = () => {}
    }
  })
  
  function disable() {
    enableProps$.next(null)
    destroySetup()
    destroySetup = () => {}
  }

  return {
    _name: config.name,
    _elementType: elementTypes[0] ?? 'svg',
    _elementTypes: elementTypes,
    _defaultParams: config.defaultParams,
    _layerIndex: config.layerIndex,
    _initShow: config.initShow,
    _enable: (enableProps) => {
      enableProps$.next(enableProps)
    },
    _disable: disable,
    // setParams: (partial) => {
    //   previousParams$.next(deepOverwrite(defaultParams$.getValue(), partial))
    // },
    _updateParams: (patch) => {
      try {
        // 檢查 data$ 資料格式是否正確
        const validation = config.validator?.(patch)
        if (validation?.status === 'error') {
          throw new Error(createValidatorErrorMessage({
            columnName: validation.columnName,
            expectToBe: validation.expectToBe,
            from: `${config.name}.params$`
          }))
        } else if (validation?.status === 'warning') {
          console.warn(createValidatorWarningMessage({
            columnName: validation.columnName,
            expectToBe: validation.expectToBe,
            from: `${config.name}.params$`
          }))
        }
      } catch (e) {
        // throw new Error(e.message)
        // 驗證失敗仍繼續執行，才不會把 Observable 資料流給中斷掉
        console.error(createOrbChartsErrorMessage(e))
      }
      const layerParams = mergeLayerParams(layerParams$.getValue(), patch)
      layerParams$.next(layerParams)
    },
    _forceReplaceParams: (full) => {
      layerParams$.next(full)
    },
    _getParams: () => {
      return layerParams$.getValue()
    },
    // injectContext: (context) => {
    //   _context = Object.assign({}, context)
    //   // re-setup layer with new context
    //   enableProps$.next(true)
    // },
    // A plugin can be mounted again on another chart after destruction.
    _destroy: disable
  }
}
