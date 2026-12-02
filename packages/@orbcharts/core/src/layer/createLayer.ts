import {
  Subject,
  BehaviorSubject,
  filter,
  takeUntil,
  switchMap,
  combineLatest,
  of,
  map,
  shareReplay,
  debounceTime,
} from "rxjs"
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
import { deepOverwrite } from "../utils/commonUtils"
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

  const layerParams$ = new BehaviorSubject<LayerParams>(Object.assign({}, config.defaultParams))

  // let _context: ChartContext<ExtendContext> = {} as ChartContext<ExtendContext>
  let destroySetup = () => {}

  const enableProps$ = new BehaviorSubject<LayerEnableProps<'svg' | 'canvas', ExtendContext, PluginParams, LayerParams> | null>(null)

  const enabledProps$ = enableProps$.pipe(
    filter(enableProps => enableProps !== null)
  )

  // show
  combineLatest({
    layerParams: layerParams$,
    enabledProps: enabledProps$
  }).pipe(
    debounceTime(0)
  ).subscribe(({ layerParams, enabledProps }) => {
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
  
  // hide
  enableProps$.pipe(filter(enableProps => enableProps === null)).subscribe(() => {
    destroySetup()
  })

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
    _disable: () => {
      enableProps$.next(null)
    },
    // setParams: (partial) => {
    //   previousParams$.next(deepOverwrite(defaultParams$.getValue(), partial))
    // },
    _updateParams: (patch) => {
      try {
        // 檢查 data$ 資料格式是否正確
        const { status, columnName, expectToBe } = config.validator(patch)
        if (status === 'error') {
          throw new Error(createValidatorErrorMessage({
            columnName,
            expectToBe,
            from: `${config.name}.params$`
          }))
        } else if (status === 'warning') {
          console.warn(createValidatorWarningMessage({
            columnName,
            expectToBe,
            from: `${config.name}.params$`
          }))
        }
      } catch (e) {
        // throw new Error(e.message)
        // 驗證失敗仍繼續執行，才不會把 Observable 資料流給中斷掉
        console.error(createOrbChartsErrorMessage(e))
      }
      const layerParams = deepOverwrite(layerParams$.getValue(), patch)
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
    _destroy: () => {
      // 不能 complete() enableProps$/layerParams$：同一個 layer 物件（隨 plugin
      // 物件）可能在 chart 銷毀後被沿用、重新 _enable() 到新的 chart instance
      // （見 createPlugin.ts destroy() 的說明）。complete() 之後 .next() 會被
      // 靜默忽略，之後的 _enable() 永遠無法讓這個 layer 重新畫出內容。
      enableProps$.next(null)
    }
  }
}