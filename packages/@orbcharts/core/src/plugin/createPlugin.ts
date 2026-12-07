import type { ChartContext, DeepPartial, DefinePluginConfig, ExtendableContext, PluginEntity } from '../types'
import {
  BehaviorSubject,
  combineLatest,
  switchMap,
  map,
  filter,
  of,
  shareReplay,
  debounceTime,
  Observable,
  Subject,
  distinctUntilChanged,
} from 'rxjs'
import type { PluginSetupProps, LayerEnableProps, PluginStateInfo } from '../types'
// import { handleElementLifecycle } from '../utils/dom-lifecycle'
// import { createSVG, createCanvasElement, createSVGGroup, createCanvas } from '../utils/dom'
// import { createPluginClassName, createLayerClassName } from '../utils/orbchartsUtils'
import { deepOverwrite } from '../utils/commonUtils'
import { createOrbChartsErrorMessage, createValidatorErrorMessage, createValidatorWarningMessage } from '../utils/errorMessage'

export const createPlugin = <
  ElementType extends 'svg' | 'canvas',
  ExtendContext extends ExtendableContext,
  PluginParams extends Record<string, any>,
  AllLayerParams extends Record<string, any>
>(elementType: ElementType, config: DefinePluginConfig<ExtendContext, PluginParams, AllLayerParams>, initPluginParams?: DeepPartial<PluginParams | AllLayerParams>): PluginEntity<ElementType, PluginParams, AllLayerParams> => {
  // const svgClassName = `${createPluginClassName(config.name)}__svg`
  // const svgGClassName = `${createPluginClassName(config.name)}__g`
  // const canvasClassName = `${createPluginClassName(config.name)}__canvas`

  // 內部保存起來的 id
  let _id = config.name
  
  let destroySetup = () => {}

  const context$ = new BehaviorSubject<ChartContext<ExtendContext> | null>(null)
  const injectedContext$ = context$.pipe(
    filter((context): context is ChartContext<ExtendContext> => context !== null)
  )

  // element 全部保存起來避免重複創建
  // const layerSVGElementsRef: Record<string, SVGElement> = {}
  // const layerCanvasElementsRef: Record<string, HTMLCanvasElement> = {}

  // 每個 plugin 實例建立「自己的」layer 實體。
  // Layer 內部狀態（enableProps$、setup 訂閱等）一次只能服務一個 plugin 實例，
  // 若跨實例共用（例如 module 層級的單例），同頁多個 plugin 會互搶 layer，
  // 造成部分圖表的 layer 不繪製或被銷毀。
  const layers = (config.layers ?? []).map((Layer) => new Layer())

  // 全部的layers
  const allLayerInstances = {
    // 將陣列轉成字典
    ...layers.reduce((acc, layer) => {
      acc[layer._name as keyof AllLayerParams] = layer
      return acc
    }, {} as Record<keyof AllLayerParams, typeof layers[number]>)
  }
  // 建構參數中的 layer 參數直接寫入各 layer（與 updateParams 走同一路徑，含 layer validator）。
  // 先前是在每次 layer setup 時把建構參數覆蓋在最新參數之上，導致：
  // 1. 之後 updateParams() 修改同一欄位會被建構參數蓋回去
  // 2. updateParams() 後再 show()/hide()，layer 重新 enable 時拿到的是「最近一次 patch」而非建構參數，建構參數遺失
  // 3. getParams() 不包含建構時傳入的 layer 參數
  if (initPluginParams) {
    Object.keys(initPluginParams).forEach((key) => {
      const layer = allLayerInstances[key as keyof AllLayerParams]
      const layerParams = (initPluginParams as Record<string, any>)[key]
      if (layer && layerParams && typeof layerParams === 'object') {
        layer._updateParams(layerParams)
      }
    })
  }
  const getAllLayerNamesSet = () => new Set(layers.map(l => l._name as keyof AllLayerParams))
  // const getParamsKeySet = (params: DeepPartial<PluginParams | AllLayerParams>): Set<keyof AllLayerParams> => {
  //   // 取得有設定 params 的 layer name
  //   if (params) {
  //     const AllLayerNamesSet = getAllLayerNamesSet()
  //     const keysOfParams = Object.keys(params) as (keyof AllLayerParams)[]
  //     return new Set(keysOfParams.filter(key => AllLayerNamesSet.has(key)))
  //   }
  //   return new Set()
  // }
  const getParamsKeys = (params: DeepPartial<PluginParams | AllLayerParams>): (keyof AllLayerParams)[] => {
    // 取得有設定 params 的 layer name
    if (params) {
      const AllLayerNamesSet = getAllLayerNamesSet()
      const keysOfParams = Object.keys(params) as (keyof AllLayerParams)[]
      return keysOfParams.filter(key => AllLayerNamesSet.has(key))
    }
    return []
  }

  // config 設定顯示的 layers
  const systemInitLayerNames = layers.reduce((prev, current) => {
    if (current._initShow) {
      prev.push(current._name as keyof AllLayerParams)
    }
    return prev
  }, [] as (keyof AllLayerParams)[])
  // 有設定 params 對應的 layers 名稱
  const initLayerNames = getParamsKeys(initPluginParams ?? {})
  // const InitLayerNameSet$ = new BehaviorSubject<Set<keyof AllLayerParams>>(getParamsKeySet(initPluginParams))
  // 有設定 show/showOnly 等的 layers 名稱
  const ShownLayerNameSet$ = new BehaviorSubject<Set<keyof AllLayerParams>>(
    new Set(initLayerNames.length > 0 ? initLayerNames : systemInitLayerNames)
  )
  // 顯示的 layers 名稱
  // const getShownLayerNames = ({ InitLayerNameSet, IsShowLayerNameSet }: { InitLayerNameSet: Set<keyof AllLayerParams>, IsShowLayerNameSet: Set<keyof AllLayerParams> | null }) => {
  //   const ShownLayerNameSet = IsShowLayerNameSet == null ? InitLayerNameSet : IsShowLayerNameSet // IsShowLayerNameSet 預設為 null
  //   return ShownLayerNameSet
  // }
  // const ShownLayerNameSet$ = combineLatest({
  //   InitLayerNameSet: InitLayerNameSet$,
  //   IsShowLayerNameSet: IsShowLayerNameSet$
  // }).pipe(
  //   debounceTime(0),
  //   // filter(({ context }) => context !== null),
  //   map(({ InitLayerNameSet, IsShowLayerNameSet }) => {
  //     return getShownLayerNames({ InitLayerNameSet, IsShowLayerNameSet })
  //   })
  // )
  // 顯示的 layers 名稱依照 layerIndex 排序
  const shownLayerNamesSeq$ = ShownLayerNameSet$.pipe(
    map(ShownLayerNameSet => {
      // 依照 layerIndex 排序
      const shownLayerNamesSeq: string[] = Array.from(ShownLayerNameSet)
        .map(name => [
          name,
          layers.find(l => l._name === name)?._layerIndex ?? -1
        ])
        .filter(([, index]) => index !== -1)
        .sort((a, b) => (a[1] as number) - (b[1] as number))
        .map(([name]) => name as string)
      return shownLayerNamesSeq
    })
  )

  // plugin 的根元素
  // const pluginElement$: Observable<SVGGElement | HTMLCanvasElement> = injectedContext$.pipe(
  //   map(context => {
  //     // -- 在 svg 或 canvas 元素底下建立 plugin 的元素 --
  //     if (elementType === 'svg') {
  //       let svgGElement: SVGGElement | null = context.svg.querySelector(`.${svgGClassName}`)
  //       if (!svgGElement) {
  //         svgGElement = createSVGGroup(svgGClassName)
  //         context.svg.appendChild(svgGElement)
  //       }
  //       return svgGElement
  //     } else if (elementType === 'canvas') {
  //       let canvasElement: HTMLCanvasElement | null = context.canvas.querySelector(`.${canvasClassName}`)
  //       if (!canvasElement) {
  //         canvasElement = createCanvasElement(canvasClassName)
  //         context.canvas.appendChild(canvasElement)
  //       }
  //       return canvasElement
  //     }
  //   })
  // )

  // 目前生效的 plugin 本身 params（預設值 + 歷次 patch 累積合併）。
  // deepOverwrite 會忽略 defaults 中不存在的 key，因此建構子參數內的
  // layer keys（如 { Bar: {} }）會被自然濾除，不會混入 plugin-level params。
  let currentPluginParams: PluginParams = deepOverwrite(
    (config.defaultParams ?? {}) as PluginParams,
    (initPluginParams ?? {}) as DeepPartial<PluginParams>
  )

  // 由 plugin 的 layerRenderer 決定支援多種繪圖類型的 layer 使用 svg 或 canvas（core 不保留參數名稱）
  const normalizeRenderer = (value: unknown): 'svg' | 'canvas' | undefined =>
    value === 'svg' || value === 'canvas' ? value : undefined
  const getLayerRenderer = (): 'svg' | 'canvas' | undefined =>
    config.layerRenderer ? normalizeRenderer(config.layerRenderer(currentPluginParams)) : undefined

  // layer 實際使用的繪圖類型：layer 支援 renderer 指定的類型時使用之，否則使用 plugin 的預設類型或 layer 唯一支援的類型
  const resolveLayerElementType = (layer: { _elementType: 'svg' | 'canvas', _elementTypes?: ('svg' | 'canvas')[] }, renderer: 'svg' | 'canvas' | undefined): 'svg' | 'canvas' => {
    const types = layer._elementTypes?.length ? layer._elementTypes : [layer._elementType ?? elementType]
    if (renderer && types.includes(renderer)) {
      return renderer
    }
    if (types.includes(elementType)) {
      return elementType
    }
    return types[0]
  }

  // update plugin params
  const patchPluginParams$ = new BehaviorSubject<DeepPartial<AllLayerParams | PluginParams>>(
    initPluginParams ?? {}
  )

  // force replace plugin params
  const forceReplacePluginParams$ = new Subject<DeepPartial<AllLayerParams | PluginParams> | undefined>()

  const pluginParams$ = new Observable<PluginParams>(subscriber => {
    // -- update --
    patchPluginParams$.subscribe(patch => {
      try {
        // 檢查 data$ 資料格式是否正確
        const validation = config.validator?.(patch as DeepPartial<PluginParams> & DeepPartial<AllLayerParams>)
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

      // currentPluginParams 已於 updateParams 中累積合併（歷次 patch 不互相覆蓋）
      subscriber.next(currentPluginParams)
    })

    // -- force replace --
    forceReplacePluginParams$.subscribe(full => {
      subscriber.next(full as PluginParams)
    })
  })
  
  // patchPluginParams$.pipe(
  //   map(patch => {
  //     try {
  //       // 檢查 data$ 資料格式是否正確
  //       const { status, columnName, expectToBe } = config.validator(patch)
  //       if (status === 'error') {
  //         throw new Error(createValidatorErrorMessage({
  //           columnName,
  //           expectToBe,
  //           from: `${config.name}.params$`
  //         }))
  //       } else if (status === 'warning') {
  //         console.warn(createValidatorWarningMessage({
  //           columnName,
  //           expectToBe,
  //           from: `${config.name}.params$`
  //         }))
  //       }
  //     } catch (e) {
  //       // throw new Error(e.message)
  //       // 驗證失敗仍繼續執行，才不會把 Observable 資料流給中斷掉
  //       console.error(createOrbChartsErrorMessage(e))
  //     }

  //     return deepOverwrite(config.defaultParams, patch as DeepPartial<PluginParams> ?? {})
  //   }),
  //   shareReplay(1)
  // )

  // plugin 執行期主動公開的狀態（updateShared 寫入），隨 _info$ 進入 context.plugins$
  const shared$ = new BehaviorSubject<Record<string, unknown>>({})
  const updateShared = (patch: Record<string, unknown>) => {
    const current = shared$.getValue()
    // 值沒有變化就不發出，避免 context.plugins$ 無意義地觸發其他 plugin 重新計算
    const isChanged = Object.keys(patch).some(key => JSON.stringify(current[key]) !== JSON.stringify(patch[key]))
    if (isChanged) {
      shared$.next({ ...current, ...patch })
    }
  }

  const pluginSetupProps$: Observable<PluginSetupProps<ExtendContext, PluginParams>> = injectedContext$.pipe(
    map((context) => {
      // const pluginSetupProps: PluginSetupProps<ExtendContext, PluginParams> = 
      //   elementType === 'svg' ? {
      //     context: context as ChartContext<ExtendContext>, // 初始化時 context 有可能被 in place 擴展
      //     svgG: pluginElement as SVGSVGElement,
      //     pluginParams$
      //   } : {
      //     context: context as ChartContext<ExtendContext>,
      //     canvas: pluginElement as HTMLCanvasElement,
      //     pluginParams$
      //   }
      return {
        context, // 初始化時 context 有可能被 in place 擴展
        pluginParams$,
        updateShared
      }
    })
    // 不能用 first()：同一個 plugin 物件可能被重新 _injectContext() 綁定到
    // 「另一個」全新的 chart instance（例如呼叫端銷毀舊 chart 後、沿用同一組
    // plugin 物件建立新 chart——React StrictMode 的掛載→清除→再掛載就是這種
    // 情境）。first() 只接受第一次注入的 context、之後永久 complete，會讓後續
    // 重新注入的 context 被靜靜地忽略，導致新 chart 的這個 plugin 永遠不會
    // 觸發 _updateLayerElements/_enable，畫面呈現「plugin 已建立、layer 群組
    // 存在，但沒有畫出任何圖形」（保留 pluginSetupProps$ 為 hot、可重複觸發）。
  )

  // 各 layer 上一次使用的繪圖類型（用於判斷 renderer 切換）
  const previousLayerElementTypes = new Map<string, 'svg' | 'canvas'>()
  // 目前的 renderer（由 plugin 的 layerRenderer 決定）
  let currentRenderer = getLayerRenderer()
  // 最近一次 setup 的狀態（renderer 切換時沿用，不重新執行 plugin setup）
  let lastSetupState: {
    pluginSetupProps: PluginSetupProps<ExtendContext, PluginParams>
    ShownLayerNameSet: Set<keyof AllLayerParams>
    shownLayerNamesSeq: string[]
  } | null = null

  // 依 renderer 更新 layer 元素；繪圖類型改變的 layer 先同步停用（執行其 cleanup），
  // 避免舊類型的繪製流程在元素重建後仍寫入群組。回傳元素與類型有變的 layer 名稱
  const updateLayerElements = (
    pluginSetupProps: PluginSetupProps<ExtendContext, PluginParams>,
    shownLayerNamesSeq: string[],
    renderer: 'svg' | 'canvas' | undefined
  ) => {
    const changedLayerNames = new Set<string>()
    layers.forEach(layer => {
      const nextType = resolveLayerElementType(layer, renderer)
      const prevType = previousLayerElementTypes.get(layer._name)
      if (prevType && prevType !== nextType) {
        layer._disable()
        changedLayerNames.add(layer._name)
      }
      previousLayerElementTypes.set(layer._name, nextType)
    })
    const layerElements = pluginSetupProps.context._updateLayerElements(
      elementType,
      _id,
      shownLayerNamesSeq.map(layer => ({
        pluginId: _id,
        pluginName: config.name,
        layerName: layer,
        layerIndex: allLayerInstances[layer as keyof AllLayerParams]._layerIndex,
        // 依 layer 支援的類型與 renderer 建立元素（同一個 plugin 可混用 svg 與 canvas layer）
        elementType: resolveLayerElementType(allLayerInstances[layer as keyof AllLayerParams], renderer)
      }))
    )
    return { layerElements, changedLayerNames }
  }

  // 啟用 layer：依 layer 實際的類型提供 svg 群組或 canvas 元素
  const enableLayer = (
    layer: typeof layers[number],
    layerElements: Record<string, SVGGElement | HTMLCanvasElement>,
    pluginSetupProps: PluginSetupProps<ExtendContext, PluginParams>,
    renderer: 'svg' | 'canvas' | undefined
  ) => {
    const layerElementType = resolveLayerElementType(layer, renderer)
    const layerEnableProps: LayerEnableProps<'svg' | 'canvas', ExtendContext, PluginParams, unknown> =
      layerElementType === 'svg'
        ? {
            svgG: layerElements[layer._name] as SVGGElement,
            context: pluginSetupProps.context,
            pluginParams$
          }
        : {
            canvas: layerElements[layer._name] as HTMLCanvasElement,
            context: pluginSetupProps.context,
            pluginParams$
          }
    layer._enable(layerEnableProps)
  }

  combineLatest({
    pluginSetupProps: pluginSetupProps$,
    ShownLayerNameSet: ShownLayerNameSet$,
    shownLayerNamesSeq: shownLayerNamesSeq$
  }).pipe(
    debounceTime(0)
  ).subscribe(({ pluginSetupProps, ShownLayerNameSet, shownLayerNamesSeq }) => {
    // 重新綁定到新 context 前，先清掉上一次 setup 留下的狀態——否則同一個
    // plugin 物件被重新注入時會疊加執行兩次 config.setup()，造成重複綁定/洩漏
    destroySetup()

    // 更新 layer elements
    const { layerElements } = updateLayerElements(pluginSetupProps, shownLayerNamesSeq, currentRenderer)

    const layerGroups = layers.flatMap(layer => {
      const node = layerElements[layer._name]
      if (!node) return []
      const element = node.tagName.toLowerCase() === 'canvas' ? node.parentNode?.parentNode as SVGElement : node as SVGElement
      return element ? [{ element, layerIndex: layer._layerIndex, layerName: layer._name }] : []
    })
    pluginSetupProps = { ...pluginSetupProps, layerGroups }
    // init plugin
    if (config.setup) {
      destroySetup = config.setup(pluginSetupProps)
    }

    // init layers
    layers.forEach((layer) => {
      if (ShownLayerNameSet.has(layer._name as keyof AllLayerParams)) {
        enableLayer(layer, layerElements, pluginSetupProps, currentRenderer)
      } else {
        layer._disable()
      }
    })

    lastSetupState = { pluginSetupProps, ShownLayerNameSet, shownLayerNamesSeq }
  })

  const getParams = () => {
    // plugin 本身的 params 在前、各 layer params 在後
    const result: Record<string, any> = Object.assign({}, currentPluginParams)
    layers.forEach((layer) => {
      result[layer._name] = layer._getParams()
    })
    return result as PluginParams | AllLayerParams
  }

  // 各 layer 目前實際的繪圖元素類型（layer 名稱 → 'svg' | 'canvas'），會隨 renderer 參數改變
  const getLayerElementTypes = (): Record<string, 'svg' | 'canvas'> => {
    const renderer = getLayerRenderer()
    return layers.reduce((acc, layer) => {
      acc[layer._name] = resolveLayerElementType(layer, renderer)
      return acc
    }, {} as Record<string, 'svg' | 'canvas'>)
  }

  // 參數變更通知（updateParams/forceReplaceParams 後觸發），供 _info$ 重新發出最新狀態
  const paramsChange$ = new BehaviorSubject<void>(undefined)

  // renderer 切換：只重建繪圖類型改變的 layer（沿用目前的 plugin context，不重新執行 plugin setup，
  // 其他 layer 不受影響）。以 paramsChange$ 觸發，避免額外訂閱 pluginParams$ 造成 validator 重複執行
  paramsChange$.pipe(
    map(() => getLayerRenderer()),
    distinctUntilChanged(),
    debounceTime(0)
  ).subscribe(renderer => {
    if (renderer === currentRenderer) {
      return
    }
    currentRenderer = renderer
    if (!lastSetupState) {
      return
    }
    const { pluginSetupProps, ShownLayerNameSet, shownLayerNamesSeq } = lastSetupState
    const { layerElements, changedLayerNames } = updateLayerElements(pluginSetupProps, shownLayerNamesSeq, renderer)
    layers.forEach(layer => {
      if (changedLayerNames.has(layer._name) && ShownLayerNameSet.has(layer._name as keyof AllLayerParams)) {
        enableLayer(layer, layerElements, pluginSetupProps, renderer)
      }
    })
  })

  // 此 plugin 目前的狀態（顯示中的 layer 與參數），由 chart 彙整成 context.plugins$，
  // 讓同一張圖中的其他 plugin 能取得彼此的資訊
  const info$: Observable<PluginStateInfo> = combineLatest([ShownLayerNameSet$, paramsChange$, shared$]).pipe(
    map(([ShownLayerNameSet, _, shared]) => ({
      hasVisibleDataLayer: config.dataLayers?.some(name => ShownLayerNameSet.has(name)) ?? false,
      shownLayers: Array.from(ShownLayerNameSet) as string[],
      params: getParams() as Record<string, any>,
      shared,
      layerElementTypes: getLayerElementTypes()
    }))
  )

  return {
    // name: `${config.name}-${Math.random().toString(36).substr(2, 9)}`,
    _name: config.name,
    _elementType: elementType,
    _info$: info$,
    // info: {
    //   name: config.name,
    //   layers: [config.name]
    // } as PluginInfo,
    // layerIndex: config.layerIndex,
    // contextExtension,
    // layer visibility controls
    _getId: () => _id,
    _setId: (id: string) => {
      _id = id
    },
    // 由 chart 注入 context
    _injectContext: (context) => {

      context$.next(Object.assign({}, context) as ChartContext<ExtendContext>)

      // context.size$.subscribe(size => {
      //   const svgGElement: SVGGElement | null = context.root.querySelector(`.${svgGClassName}`)
      //   const canvasElement: HTMLCanvasElement | null = context.root.querySelector(`.${canvasClassName}`)
      //   if (svgGElement) {
      //     svgGElement.setAttribute('width', size.width.toString())
      //     svgGElement.setAttribute('height', size.height.toString())
      //   }
      //   if (canvasElement) {
      //     canvasElement.width = size.width
      //     canvasElement.height = size.height
      //   }
      // })

      // if (config.setup) {
      //   // const extension: ExtendContext = config.setup(context)
      //   // Object.assign(context, extension)
      //   config.setup({
      //     context: context as ChartContext<ExtendContext>,
      //     svg: mainSvgElement!,
      //     canvas: mainCanvasElement!,
      //     pluginParams$
      //   })
      // }
      
      // 顯示全部 layers
      // IsShowLayerNameSet$.next(getAllLayerNamesSet())
    },
    show: (names: (keyof AllLayerParams) | (keyof AllLayerParams)[]) => {
      names = Array.isArray(names) ? names : [names]
      ShownLayerNameSet$.next(new Set([...Array.from(ShownLayerNameSet$.getValue()), ...names]))
    },
    showOnly: (names: (keyof AllLayerParams) | (keyof AllLayerParams)[]) => {
      names = Array.isArray(names) ? names : [names]
      ShownLayerNameSet$.next(new Set([...names]))
    },
    showAll: () => {
      ShownLayerNameSet$.next(getAllLayerNamesSet())
    },
    hide: (names: (keyof AllLayerParams) | (keyof AllLayerParams)[]) => {
      names = Array.isArray(names) ? names : [names]
      ShownLayerNameSet$.next(new Set([...Array.from(ShownLayerNameSet$.getValue()).filter(name => !names.includes(name))]))
    },
    hideAll: () => {
      ShownLayerNameSet$.next(new Set())
    },
    toggle: (names: (keyof AllLayerParams) | (keyof AllLayerParams)[]) => {
      names = Array.isArray(names) ? names : [names]
      Array.from(ShownLayerNameSet$.getValue()).forEach(shown => {
        if (names.includes(shown)) {
          names.splice(names.indexOf(shown), 1)
        } else {
          names.push(shown)
        }
      })
      ShownLayerNameSet$.next(new Set(names))
    },
    getShownLayerNames: () => {
      // const ShownLayerNameSet = getShownLayerNames({
      //   InitLayerNameSet: InitLayerNameSet$.getValue(),
      //   IsShowLayerNameSet: IsShowLayerNameSet$.getValue()
      // })
      return Array.from(ShownLayerNameSet$.getValue())
    },
    // layer params
    // setLayers: (partial: DeepPartial<PluginParams>) => {
    //   params = { ...params, ...partial }
    // },
    updateParams: (patch: DeepPartial<PluginParams | AllLayerParams>) => {
      // plugin params（累積合併至目前值，使連續多次 updateParams 不互相覆蓋）
      currentPluginParams = deepOverwrite(currentPluginParams, patch as DeepPartial<PluginParams>)
      patchPluginParams$.next(patch)
      // layer params
      Object.keys(patch).forEach((key) => {
        const layer = allLayerInstances[key as keyof AllLayerParams]
        if (layer) {
          layer._updateParams((patch as Record<string, any>)[key])
        }
      })
      paramsChange$.next()

      // InitLayerNameSet$.next(getParamsKeySet(patch))
    },
    forceReplaceParams: (full: PluginParams | AllLayerParams) => {
      // plugin params
      currentPluginParams = full as PluginParams
      forceReplacePluginParams$.next(full)
      // layer params
      Object.keys(full).forEach((key) => {
        const layer = allLayerInstances[key as keyof AllLayerParams]
        if (layer) {
          layer._forceReplaceParams((full as Record<string, any>)[key])
        }
      })
      paramsChange$.next()
      // InitLayerNameSet$.next(getParamsKeySet(full))
    },
    getParams,
    // layer: <LayerName extends keyof PluginParams>(name: LayerName) => ({
    //   // set: (partial: DeepPartial<PluginParams[LayerName]>) => {
    //   //   if (params[name]) {
    //   //     params[name] = { ...params[name], ...partial }
    //   //   }
    //   // },
    //   update: (patch: DeepPartial<PluginParams[LayerName]>) => {
    //     if (params[name]) {
    //       params[name] = { ...params[name], ...patch }
    //     }
    //   },
    //   replace: (full: PluginParams[LayerName]) => {
    //     params[name] = full
    //   },
    //   show: () => {
    //     // implementation for showing this layer
    //   },
    //   hide: () => {
    //     // implementation for hiding this layer
    //   },
    //   toggle: () => {
    //     // implementation for toggling this layer
    //   }
    // }),
    destroy: () => {
      destroySetup()
      // 清除公開的狀態（不 complete，理由同下）
      shared$.next({})
      // 不能 complete() context$/ShownLayerNameSet$：這個 plugin 物件本身可能被
      // 銷毀後的 chart 沿用、重新 _injectContext() 到「另一個」全新的 chart
      // instance（React StrictMode 的掛載→清除→再掛載就是這種情境，見
      // _injectContext 上方註解）。RxJS 的 Subject 一旦 complete()，之後任何
      // .next() 都會被靜默忽略——把這裡 complete 掉會讓重新注入的 context 永遠
      // 失效，畫面呈現「plugin 已建立、layer 群組存在，但沒有畫出任何圖形」甚至
      // 連 layer 群組都不會建立。這兩個 Subject 的訂閱設計上就是要跟著 plugin
      // 物件活一輩子、反應每次新的注入，不需要也不應該在 destroy 時終結它們。

      // layers 為本實例專屬，destroy 不影響其他 plugin 實例
      layers.forEach((layer) => {
        layer._destroy()
      })
    },
    // // outputs
    // layers$: new Observable<Record<string, PluginParams>>(subscriber => {
    //   subscriber.next(params)
    // })
  }
}