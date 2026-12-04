import {
  Subject,
  BehaviorSubject,
  Observable,
  EMPTY,
  shareReplay,
  takeUntil,
  filter,
  switchMap,
  of,
  iif,
  map,
  debounceTime,
  throttleTime,
  distinctUntilChanged,
  mergeWith,
  share,
  combineLatest,
  catchError
} from 'rxjs'
import type {
  DeepPartial,
  CreateChart,
  PartialChartOptions,
  ChartContext,
  RawData,
  Encoding,
  ModelData,
  PluginInfo,
  PluginEntity,
  Theme,
  EventData,
  Size,
  SizeConfig,
  ValidatorResult,
  LayerInfo,
  ModelType,
  ColorScaleInfo,
} from '../types'
import {
  isDom,
  isPlainObject,
  removeElementChildren,
  deepOverwrite,
  validateObject,
  createValidatorErrorMessage,
  createValidatorWarningMessage,
  createOrbChartsErrorMessage,
  resizeObservable,
  createUnexpectedErrorMessage,
  createSVG,
  createSVGGroup,
  computeColorDomains,
  getColorDomainDatums,
  resolveThemeColors,
  resolveLocale,
  resolveTrendColor,
  resolveSeriesColorKeys
} from '../utils'
import { DEFAULT_DATA_ENCODING, DEFAULT_THEME, DEFAULT_SIZE_CONFIG } from './defaults'
import { createSeriesData } from './createSeriesData'
import { createGridData } from './createGridData'
import { createMultivariateData } from './createMultivariateData'
import { createGraphData } from './createGraphData'
import { createTreeData } from './createTreeData'
import { handleElementLifecycle } from '../utils/dom-lifecycle'
import { createLayerClassName } from '../utils/orbchartsUtils'

interface LayerMakerInfo extends LayerInfo {
  pluginSeq: number
}

function elementValidator (element: HTMLElement | Element): ValidatorResult {
  const result = validateObject({ element }, {
    element: {
      toBe: 'Dom',
      test: (value: any) => isDom(value)
    },
  })
  
  return result
}

function sizeOptionsValidator (sizeConfig: DeepPartial<SizeConfig>): ValidatorResult {
  const result = validateObject(sizeConfig, {
    width: {
      toBe: '"auto" | number',
      test: (value: any) => value === 'auto' || typeof value === 'number'
    },
    height: {
      toBe: '"auto" | number',
      test: (value: any) => value === 'auto' || typeof value === 'number'
    },
    resizeDebounce: {
      toBe: 'number',
      test: (value: any) => typeof value === 'number'
    }
  })
  return result
}

function themeOptionsValidator (themeConfig: DeepPartial<Theme>): ValidatorResult {
  const result = validateObject(themeConfig, {
    colorScheme: {
      toBe: '"dark" | "light" | "auto"',
      test: (value: any) => value === 'dark' || value === 'light' || value === 'auto'
    },
    colors: {
      toBeTypes: ['object'],
      test: (value: any) => {
        return value.light && value.dark
      }
    },
    fontSize: {
      toBeTypes: ['string'],
    },
    trendColor: {
      toBe: '"auto" | "redUp" | "greenUp"',
      test: (value: any) => value === 'auto' || value === 'redUp' || value === 'greenUp'
    },
  })
  if (themeConfig.colors) {
    const colorsResult = validateObject(themeConfig.colors, {
      light: {
        toBeTypes: ['object'],
        test: (value: any) => {
          return value.data && value.primary && value.secondary && value.dataContrast && value.background
        }
      },
      dark: {
        toBeTypes: ['object'],
        test: (value: any) => {
          return value.data && value.primary && value.secondary && value.dataContrast && value.background
        }
      }
    })
    if (colorsResult.status === 'error') {
      return colorsResult
    }
    if (themeConfig.colors.light) {
      const lightColorsResult = validateObject(themeConfig.colors.light, {
        data: {
          toBeTypes: ['string[]']
        },
        primary: {
          toBeTypes: ['string']
        },
        secondary: {
          toBeTypes: ['string']
        },
        dataContrast: {
          toBeTypes: ['string[]']
        },
        background: {
          toBeTypes: ['string']
        },
        sequential: {
          toBe: 'string[]（2 個以上）',
          test: (value: any) => Array.isArray(value) && value.length >= 2 && value.every((v: any) => typeof v === 'string')
        },
        diverging: {
          toBe: 'string[]（2 個以上）',
          test: (value: any) => Array.isArray(value) && value.length >= 2 && value.every((v: any) => typeof v === 'string')
        },
        positive: {
          toBeTypes: ['string']
        },
        negative: {
          toBeTypes: ['string']
        }
      })
      if (lightColorsResult.status === 'error') {
        return lightColorsResult
      }
    }
    if (themeConfig.colors.dark) {
      const darkColorsResult = validateObject(themeConfig.colors.dark, {
        data: {
          toBeTypes: ['string[]']
        },
        primary: {
          toBeTypes: ['string']
        },
        secondary: {
          toBeTypes: ['string']
        },
        dataContrast: {
          toBeTypes: ['string[]']
        },
        background: {
          toBeTypes: ['string']
        },
        sequential: {
          toBe: 'string[]（2 個以上）',
          test: (value: any) => Array.isArray(value) && value.length >= 2 && value.every((v: any) => typeof v === 'string')
        },
        diverging: {
          toBe: 'string[]（2 個以上）',
          test: (value: any) => Array.isArray(value) && value.length >= 2 && value.every((v: any) => typeof v === 'string')
        },
        positive: {
          toBeTypes: ['string']
        },
        negative: {
          toBeTypes: ['string']
        }
      })
      if (darkColorsResult.status === 'error') {
        return darkColorsResult
      }
    }
  }
  return result
}

function encodingOptionsValidator (encodingConfig: DeepPartial<Encoding>): ValidatorResult {
  const result = validateObject(encodingConfig, {
    dataset: {
      toBeTypes: ['object']
    },
    series: {
      toBeTypes: ['object']
    },
    category: {
      toBeTypes: ['object']
    },
    value: {
      toBeTypes: ['object']
    },
    multivariate: {
      // EncodingMultivariateItem 的陣列（各欄位於下方檢查）
      toBeTypes: ['object[]']
    },
    color: {
      toBeTypes: ['object']
    }
  })
  if (encodingConfig.dataset) {
    const datasetResult = validateObject(encodingConfig.dataset, {
      from: {
        toBeTypes: ['string']
      },
      sort: {
        toBe: '"original" | "alphabetical" | string[]',
        test: (value: any) => value === 'original' || value === 'alphabetical' || (Array.isArray(value) && value.every((v) => typeof v === 'string'))
      },
      ignore: {
        toBeTypes: ['boolean']
      }
    })
    if (datasetResult.status === 'error') {
      return datasetResult
    }
  }
  if (encodingConfig.series) {
    const seriesResult = validateObject(encodingConfig.series, {
      from: {
        toBeTypes: ['string']
      },
      sort: {
        toBe: '"original" | "alphabetical" | string[]',
        test: (value: any) => value === 'original' || value === 'alphabetical' || (Array.isArray(value) && value.every((v) => typeof v === 'string'))
      },
      ignore: {
        toBeTypes: ['boolean']
      }
    })
    if (seriesResult.status === 'error') {
      return seriesResult
    }
  }
  if (encodingConfig.category) {
    const categoryResult = validateObject(encodingConfig.category, {
      from: {
        toBeTypes: ['string']
      },
      sort: {
        toBe: '"original" | "alphabetical" | "time" | string[]',
        test: (value: any) => value === 'original' || value === 'alphabetical' || value === 'time' || (Array.isArray(value) && value.every((v) => typeof v === 'string'))
      },
      ignore: {
        toBeTypes: ['boolean']
      },
      type: {
        toBe: '"text" | "time"',
        test: (value: any) => value === 'text' || value === 'time'
      }
    })
    if (categoryResult.status === 'error') {
      return categoryResult
    }
  }
  if (encodingConfig.value) {
    const valueResult = validateObject(encodingConfig.value, {
      from: {
        toBeTypes: ['string']
      },
      sort: {
        toBe: '"original" | "asc" | "desc"',
        test: (value: any) => value === 'original' || value === 'asc' || value === 'desc'
      },
      aggregate: {
        toBe: '"sum" | "mean" | "median" | "min" | "max" | "count" | "none"',
        test: (value: any) => ['sum', 'mean', 'median', 'min', 'max', 'count', 'none'].includes(value)
      },
      fold: {
        toBe: '"none" | Array<{ from: string, name: string }>（name 不可重複）',
        test: (value: any) => value === 'none'
          || (Array.isArray(value)
            && value.length > 0
            && value.every((v: any) => v && typeof v.from === 'string' && typeof v.name === 'string')
            && new Set(value.map((v: any) => v.name)).size === value.length)
      }
    })
    if (valueResult.status === 'error') {
      return valueResult
    }
  }
  if (encodingConfig.multivariate) {
    const multivariateResult = validateObject({ multivariate: encodingConfig.multivariate}, {
      multivariate: {
        toBe: 'Array<{ from: string, name: string, type?: "number" | "time" }>',
        test: (value: any) => Array.isArray(value)
          && value.every((v) => v && typeof v.from === 'string' && typeof v.name === 'string'
            && (v.type === undefined || v.type === 'number' || v.type === 'time'))
      }
    })
    if (multivariateResult.status === 'error') {
      return multivariateResult
    }
  }
  if (encodingConfig.color) {
    const colorResult = validateObject(encodingConfig.color, {
      by: {
        toBe: '"index" | "series" | "category" | "dataset" | "value"',
        test: (value: any) => ['index', 'series', 'category', 'dataset', 'value'].includes(value)
      },
      scale: {
        toBe: '"sequential" | "diverging"',
        test: (value: any) => value === 'sequential' || value === 'diverging'
      },
      domain: {
        toBe: '"auto" | [number, number]',
        test: (value: any) => value === 'auto' || (Array.isArray(value) && value.length === 2 && value.every((v: any) => typeof v === 'number'))
      },
      midpoint: {
        toBeTypes: ['number']
      },
      dimension: {
        toBeTypes: ['string', 'number']
      },
      assign: {
        toBe: '"auto" | Record<string, number | string>（number 為非負整數的色票索引，string 為色碼）',
        test: (value: any) => value === 'auto'
          || (isPlainObject(value)
            && Object.values(value).every((v: any) => typeof v === 'string' || (typeof v === 'number' && Number.isInteger(v) && v >= 0)))
      }
    })
    if (colorResult.status === 'error') {
      return colorResult
    }
  }
  return result
}

function dataValidator (data: RawData): ValidatorResult {
  // 先檢查 data 的基本格式
  const result = validateObject({ data }, {
    data: {
      toBe: 'RawDataColumn[] | RawDataColumn[][]',
      // 畢免資料量過大檢查不完，不深度檢查
      test: (value) => Array.isArray(value) && value.every((d) => Array.isArray(d) || isPlainObject(d))
    }
  })
  return result
}

function pluginsValidator (plugins: PluginEntity<any, any, any>[]): ValidatorResult {
  const result = validateObject({ plugins }, {
    plugins: {
      toBe: `PluginEntity[]`,
      test: (value: PluginEntity<any, any, any>[]) => {
        return Array.isArray(value)
          && value.every((v) => isPlainObject(v) && typeof v._name === 'string' && typeof v._injectContext === 'function')
      }
    }
  })
  return result
}

function chartOptionsValidator (chartOptionsPartial: PartialChartOptions): ValidatorResult {
  if (!chartOptionsPartial) {
    // chartOptions 可為空值
    return { status: 'success', columnName: '', expectToBe: '' }
  }
  const result = validateObject(chartOptionsPartial, {
    size: {
      toBeTypes: ['object']
    },
    theme: {
      toBeTypes: ['object']
    },
    data: {
      toBe: 'RawDataColumn[] | RawDataColumn[][]',
      // 畢免資料量過大檢查不完，不深度檢查
      test: (value) => Array.isArray(value)
    },
    encoding: {
      toBeTypes: ['object']
    },
    locale: {
      toBeTypes: ['string']
    },
    plugins: {
      toBe: `PluginEntity[]`,
      test: (value: PluginEntity<any, any, any>[]) => {
        return Array.isArray(value)
          && value.every((v) => isPlainObject(v) && typeof v._name === 'string' && typeof v._injectContext === 'function')
      }
    }
  })
  if (result.status === 'error') {
    return result
  }
  if (chartOptionsPartial.size) {
    const sizeResult = sizeOptionsValidator(chartOptionsPartial.size)
    if (sizeResult.status === 'error') {
      return sizeResult
    }
  }
  if (chartOptionsPartial.theme) {
    const themeResult = themeOptionsValidator(chartOptionsPartial.theme)
    if (themeResult.status === 'error') {
      return themeResult
    }
  }
  if (chartOptionsPartial.encoding) {
    const encodingResult = encodingOptionsValidator(chartOptionsPartial.encoding)
    if (encodingResult.status === 'error') {
      return encodingResult
    }
  }
  if (chartOptionsPartial.data) {
    const dataResult = dataValidator(chartOptionsPartial.data)
    if (dataResult.status === 'error') {
      return dataResult
    }
  }
  if (chartOptionsPartial.plugins) {
    const pluginsResult = pluginsValidator(chartOptionsPartial.plugins)
    if (pluginsResult.status === 'error') {
      return pluginsResult
    }
  }
  return result
}

const SVG_NS = 'http://www.w3.org/2000/svg'

/**
 * canvas layer 的元素：在根 svg 的 layer 群組（<g>）中以 <foreignObject> 放入 <canvas>。
 * 如此 canvas layer 與 svg layer 共用同一個根 svg、依 layerIndex 交錯排列，
 * canvas 不直接接收滑鼠事件（pointer-events: none），layer 以 registerCanvasPointerTarget() 登記命中判斷，由根 svg 分派。
 * canvas 的 CSS 尺寸由 core 依圖表尺寸維護；像素緩衝區（width/height × devicePixelRatio）
 * 由 layer 繪製前呼叫 prepareCanvasContext() 設定，避免 core 調整尺寸時清空 layer 已繪製的內容。
 */
function createCanvasLayerElement (layerGroup: SVGGElement, size: Size | null): HTMLCanvasElement {
  const foreignObject = document.createElementNS(SVG_NS, 'foreignObject')
  foreignObject.setAttribute('x', '0')
  foreignObject.setAttribute('y', '0')
  // canvas 與圖表一樣大，不直接接收滑鼠事件以免遮住下層 layer；
  // 需要滑鼠事件的 layer 以 registerCanvasPointerTarget() 登記命中判斷，由根 svg 統一分派
  foreignObject.style.pointerEvents = 'none'
  const canvas = document.createElement('canvas')
  canvas.style.display = 'block'
  canvas.style.pointerEvents = 'none'
  foreignObject.appendChild(canvas)
  layerGroup.appendChild(foreignObject)
  if (size) {
    resizeCanvasLayerElement(canvas, size)
  }
  return canvas
}

// 切換繪圖類型時重設 layer 群組：移除所有子元素，以及 class 以外的屬性與樣式
// （例如 svg layer 在群組上設定的 transform，若保留會讓之後的 canvas 位置偏移）
function resetLayerGroup (layerGroup: SVGGElement) {
  removeElementChildren(layerGroup)
  Array.from(layerGroup.attributes)
    .filter(attribute => attribute.name !== 'class')
    .forEach(attribute => layerGroup.removeAttribute(attribute.name))
}

function resizeCanvasLayerElement (canvas: HTMLCanvasElement, size: Size) {
  const foreignObject = canvas.parentElement
  if (foreignObject) {
    foreignObject.setAttribute('width', String(size.width))
    foreignObject.setAttribute('height', String(size.height))
  }
  canvas.style.width = `${size.width}px`
  canvas.style.height = `${size.height}px`
}

function createLayerElementsUpdater ({ svgElement$, size$, pluginsInstance$, destroy$ }:{
  svgElement$: BehaviorSubject<SVGElement | null>
  size$: Observable<Size>
  pluginsInstance$: BehaviorSubject<PluginEntity<any, unknown, unknown>[]>
  destroy$: Subject<unknown>
}) {
  // 紀錄 layer 陣列的資訊（svg 與 canvas layer 共用同一個根 svg，依 layerIndex、pluginSeq 排序）
  let layerInfo: LayerMakerInfo[] = []
  // 產生新的 layer 資訊
  const createLayerInfo = (fromPluginId: string, fetchLayerInfo: LayerMakerInfo[]) => {
    const pluginSeq = pluginsInstance$.getValue().reduce((acc, plugin, index) => {
      acc[plugin._getId()] = index
      return acc
    }, {} as Record<string, number>)
    const addedLayerInfo: LayerMakerInfo[] = fetchLayerInfo.map(info => ({
      ...info,
      pluginSeq: pluginSeq[info.pluginId]
    }))
    return layerInfo
      .filter((info) => info.pluginId !== fromPluginId)
      .map(info => ({
        ...info,
        pluginSeq: pluginSeq[info.pluginId]
      }))
      .concat(addedLayerInfo)
      .sort((a, b) => {
        // 優先排layerIndex再排pluginSeq
        return a.layerIndex - b.layerIndex || a.pluginSeq - b.pluginSeq
      })
  }
  // layer 群組（<g>）與 canvas layer 的 canvas 元素
  const layerSVGElementsRef: Record<string, SVGGElement> = {}
  const layerCanvasElementsRef: Record<string, HTMLCanvasElement> = {}

  // 目前的圖表尺寸（建立 canvas 時使用），尺寸變動時同步更新所有 canvas layer
  let currentSize: Size | null = null
  size$.pipe(takeUntil(destroy$)).subscribe(size => {
    currentSize = size
    Object.values(layerCanvasElementsRef).forEach(canvas => resizeCanvasLayerElement(canvas, size))
  })

  return <ElementType extends 'svg' | 'canvas'>(elementType: ElementType, fromPluginId: string, fetchLayerInfo: LayerInfo[])
    : Record<string, SVGGElement | HTMLCanvasElement> => {
    
    const element = svgElement$.getValue()
    
    if (!element) {
      return {}
    }
    
    // 未指定 elementType 的 layer 沿用傳入的類型（plugin 的預設類型）
    const fetchLayerMakerInfo = fetchLayerInfo.map(info => ({
      ...info,
      elementType: info.elementType ?? elementType
    })) as LayerMakerInfo[]
    const newLayerInfo = createLayerInfo(fromPluginId, fetchLayerMakerInfo)
    const sortedLayerClassNames = newLayerInfo.map(info => createLayerClassName(info.pluginId, info.layerName))
    const elementTypeMap = new Map(newLayerInfo.map(info => [createLayerClassName(info.pluginId, info.layerName), info.elementType ?? 'svg']))

    // 根據新的 layerInfo 來更新 DOM 結構（所有 layer 皆為根 svg 底下的 <g>）
    handleElementLifecycle(
      element,
      sortedLayerClassNames,
      layerSVGElementsRef,
      (elementClassName) => createSVGGroup(elementClassName),
      {
        onExit: (_element, elementClassName) => {
          delete layerCanvasElementsRef[elementClassName]
        }
      }
    )
    layerInfo = newLayerInfo

    // canvas layer：群組內放入 <foreignObject><canvas>；類型改變時（svg ↔ canvas）重建群組內容
    sortedLayerClassNames.forEach(elementClassName => {
      const layerGroup = layerSVGElementsRef[elementClassName]
      const isCanvas = elementTypeMap.get(elementClassName) === 'canvas'
      const canvas = layerCanvasElementsRef[elementClassName]
      if (isCanvas && (!canvas || canvas.parentElement?.parentNode !== layerGroup)) {
        // svg → canvas：清除 svg layer 留下的內容與群組屬性（如 transform），再放入 canvas
        resetLayerGroup(layerGroup)
        layerCanvasElementsRef[elementClassName] = createCanvasLayerElement(layerGroup, currentSize)
      } else if (!isCanvas && canvas) {
        // canvas → svg：移除 canvas，svg layer 重新在群組內繪製
        resetLayerGroup(layerGroup)
        delete layerCanvasElementsRef[elementClassName]
      }
    })

    // 回傳目前pluginId的elements (Record<layerName, element>)：canvas layer 回傳 canvas，svg layer 回傳 <g>
    return Object.entries(layerSVGElementsRef)
      .reduce((prev, [key, layerGroup]) => {
        const [orbchartsPrefix, pluginId, layerName] = key.split('-')
        if (pluginId === fromPluginId) {
          prev[layerName] = layerCanvasElementsRef[key] ?? layerGroup
        }
        return prev
      }, {} as Record<string, SVGGElement | HTMLCanvasElement>)
  }
}

export const createChart: CreateChart = (element, options) => {
  try {
    const { status, columnName, expectToBe } = chartOptionsValidator(options)
    if (status === 'error') {
      throw new Error(createValidatorErrorMessage({
        columnName,
        expectToBe,
        from: 'Chart.constructor'
      }))
    } else if (status === 'warning') {
      console.warn(createValidatorWarningMessage({
        columnName,
        expectToBe,
        from: 'Chart.constructor'
      }))
    } else {
      const { status, columnName, expectToBe } = elementValidator(element)
      if (status === 'error') {
        throw new Error(createValidatorErrorMessage({
          columnName,
          expectToBe,
          from: 'Chart.constructor'
        }))
      } else if (status === 'warning') {
        console.warn(createValidatorWarningMessage({
          columnName,
          expectToBe,
          from: 'Chart.constructor'
        }))
      }
    }
  } catch (e) {
    throw new Error(e)
  }

  const destroy$ = new Subject()

  // data
  const rawData$ = new BehaviorSubject<RawData>(options?.data || [])
  // data encoding
  const defaultEncoding = options && options.encoding
    ? deepOverwrite(DEFAULT_DATA_ENCODING, options.encoding)
    : DEFAULT_DATA_ENCODING
  const currentEncoding$ = new BehaviorSubject<Encoding>(defaultEncoding)
  // theme
  const defaultTheme = options && options.theme
    ? deepOverwrite(DEFAULT_THEME, options.theme)
    : DEFAULT_THEME
  // const defaultTheme$ = new BehaviorSubject<Theme>(defaultTheme)
  // const previousTheme$ = new BehaviorSubject<Theme>(defaultTheme)
  const currentTheme$ = new BehaviorSubject<Theme>(defaultTheme)
  // locale（'auto' 或 BCP 47 語系標籤）
  const currentLocale$ = new BehaviorSubject<string>(options?.locale ?? 'auto')
  // plugins
  const pluginsInstance$ = new BehaviorSubject<PluginEntity<'svg' | 'canvas', unknown, unknown>[]>(options?.plugins || [])
  // size
  const defaultSizeConfig = options && options.size
    ? deepOverwrite(DEFAULT_SIZE_CONFIG, options.size)
    : DEFAULT_SIZE_CONFIG
  const sizeConfig$ = new BehaviorSubject<SizeConfig>(defaultSizeConfig)
  // elements
  const svgElement$ = new BehaviorSubject<SVGElement | null>(null)


  // chart context
  const context: ChartContext<{}> = (() => {
    // 監聽外層的element尺寸
    const size$: Observable<Size> = sizeConfig$.pipe(
      switchMap(sizeConfig => {
        return iif(
          () => 
            sizeConfig.width === 'auto' || sizeConfig.height === 'auto',
            // 有 'auto' 的話就監聽element的尺寸
            resizeObservable(element).pipe(
              map((d) => {
                return {
                  width: sizeConfig.width === 'auto' ? d.width : sizeConfig.width,
                  height: sizeConfig.height === 'auto'
                    ? (d.height <= 0 ? d.width : d.height) // html高度很容易出現0的狀況，為避免顯示不出來這種情況就和width相等
                    : sizeConfig.height
                }
              }),
              debounceTime(sizeConfig.resizeDebounce),
              distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b))
            ),
            of({
              width: sizeConfig.width as number,
              height: sizeConfig.height as number
            })
        )
      }),
      takeUntil(destroy$),
      shareReplay(1)
    )
    // const encoding$ = new Observable<Encoding>(subscriber => {
    //   currentEncoding$.subscribe(data => {
    //     subscriber.next(data)
    //   })
    // }).pipe(
    //   shareReplay(1)
    // )
    const encoding$ = currentEncoding$
      .asObservable()
      .pipe(
        shareReplay(1)
      )
    // 依數值上色時，記錄各資料模型的數值範圍（只有被 Plugin 使用而計算的資料模型才會記錄）
    const colorDomains$ = new BehaviorSubject<Partial<Record<ModelType, [number, number][]>>>({})
    const updateColorDomains = (modelType: ModelType, data: unknown[], encoding: Encoding) => {
      const current = colorDomains$.getValue()
      if (encoding.color.by !== 'value') {
        if (Object.keys(current).length) {
          colorDomains$.next({})
        }
        return
      }
      const domains = computeColorDomains(getColorDomainDatums(modelType, data), modelType, encoding)
      if (JSON.stringify(current[modelType]) !== JSON.stringify(domains)) {
        colorDomains$.next({ ...current, [modelType]: domains })
      }
    }
    const colorScale$: Observable<ColorScaleInfo | null> = combineLatest([
      currentEncoding$,
      currentTheme$,
      colorDomains$
    ]).pipe(
      map(([encoding, theme, domains]) => {
        if (encoding.color.by !== 'value') {
          return null
        }
        const scale: ColorScaleInfo['scale'] = encoding.color.scale === 'diverging' ? 'diverging' : 'sequential'
        return {
          scale,
          midpoint: encoding.color.midpoint ?? 0,
          colors: resolveThemeColors(theme)[scale],
          domains
        }
      }),
      distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
      shareReplay(1)
    )
    // 整張圖共用的 series 顏色順序（encoding.color.by 為 'series' 時才計算；各資料模型依 series 名稱取色，fold 與 multivariate 的 series 不會撞色）
    const seriesColorKeys$ = combineLatest([
      rawData$,
      currentEncoding$
    ]).pipe(
      debounceTime(0),
      map(([rawData, encoding]) => encoding.color.by === 'series'
        ? resolveSeriesColorKeys(rawData, encoding)
        : undefined),
      shareReplay(1)
    )
    const seriesData$ = combineLatest([
      rawData$,
      currentEncoding$,
      currentTheme$,
      seriesColorKeys$
    ]).pipe(
      debounceTime(0),
      map(([rawData, encoding, theme, seriesColorKeys]) => {
        try {
          const data = createSeriesData(rawData, encoding, theme, seriesColorKeys)
          updateColorDomains('series', data, encoding)
          return data
        } catch (e) {
          throw new Error(createUnexpectedErrorMessage({
            from: 'Chart.seriesData$',
            systemMessage: e
          }))
        }
      }),
      catchError((e) => {
        console.error(createOrbChartsErrorMessage(e))
        return EMPTY
      }),
      shareReplay(1)
    )
    const gridData$ = combineLatest([
      rawData$,
      currentEncoding$,
      currentTheme$,
      seriesColorKeys$
    ]).pipe(
      debounceTime(0),
      map(([rawData, encoding, theme, seriesColorKeys]) => {
        try {
          const data = createGridData(rawData, encoding, theme, seriesColorKeys)
          updateColorDomains('grid', data, encoding)
          return data
        } catch (e) {
          throw new Error(createUnexpectedErrorMessage({
            from: 'Chart.gridData$',
            systemMessage: e
          }))
        }
      }),
      catchError((e) => {
        console.error(createOrbChartsErrorMessage(e))
        return EMPTY
      }),
      shareReplay(1)
    )
    const multivariateData$ = combineLatest([
      rawData$,
      currentEncoding$,
      currentTheme$,
      seriesColorKeys$
    ]).pipe(
      debounceTime(0),
      map(([rawData, encoding, theme, seriesColorKeys]) => {
        try {
          const data = createMultivariateData(rawData, encoding, theme, seriesColorKeys)
          updateColorDomains('multivariate', data, encoding)
          return data
        } catch (e) {
          throw new Error(createUnexpectedErrorMessage({
            from: 'Chart.multivariateData$',
            systemMessage: e
          }))
        }
      }),
      catchError((e) => {
        console.error(createOrbChartsErrorMessage(e))
        return EMPTY
      }),
      shareReplay(1)
    )
    const graphData$ = combineLatest([
      rawData$,
      currentEncoding$,
      currentTheme$
    ]).pipe(
      debounceTime(0),
      map(([rawData, encoding, theme]) => {
        try {
          const data = createGraphData(rawData, encoding, theme)
          updateColorDomains('graph', data, encoding)
          return data
        } catch (e) {
          throw new Error(createUnexpectedErrorMessage({
            from: 'Chart.graphData$',
            systemMessage: e
          }))
        }
      }),
      catchError((e) => {
        console.error(createOrbChartsErrorMessage(e))
        return EMPTY
      }),
      shareReplay(1)
    )
    const treeData$ = combineLatest([
      rawData$,
      currentEncoding$,
      currentTheme$
    ]).pipe(
      debounceTime(0),
      map(([rawData, encoding, theme]) => {
        try {
          const data = createTreeData(rawData, encoding, theme)
          updateColorDomains('tree', data, encoding)
          return data
        } catch (e) {
          throw new Error(createUnexpectedErrorMessage({
            from: 'Chart.treeData$',
            systemMessage: e
          }))
        }
      }),
      catchError((e) => {
        console.error(createOrbChartsErrorMessage(e))
        return EMPTY
      }),
      shareReplay(1)
    )
    const plugins$ = new BehaviorSubject<PluginInfo[]>([])
    pluginsInstance$.pipe(takeUntil(destroy$)).subscribe(plugins => {
      const pluginIdRecord: Record<string, string> = {}
      const pluginIds = plugins.map(plugin => {
        let id = plugin._getId()
        if (pluginIdRecord[id]) {
          // 原本id加上序號
          const prevNo = pluginIdRecord[id].split('[')[1]?.split(']')[0] || '0'
          const newNo = parseInt(prevNo) + 1
          id = `${id.split('[')[0]}[${newNo}]`
        }
        pluginIdRecord[id] = plugin._getId()
        return id
      })
      // 更新 plugin 實例的 id（確保唯一性）
      plugins.forEach((plugin, index) => plugin._setId(pluginIds[index]))
    })
    // 彙整各 plugin 的狀態——plugin 的 show/hide/updateParams 等操作也會即時反映。
    // （_info$ 以 BehaviorSubject 為來源，訂閱時同步發出，因此 plugins$ 會在
    //   下方注入 context 之前就有值，plugin/layer setup 時即可取得完整資訊）
    pluginsInstance$.pipe(
      switchMap(plugins => {
        if (plugins.length === 0) {
          return of([] as PluginInfo[])
        }
        return combineLatest(plugins.map(plugin => plugin._info$.pipe(
          map(info => ({
            id: plugin._getId(),
            name: plugin._name,
            elementType: plugin._elementType,
            ...info
          }) as PluginInfo)
        )))
      }),
      takeUntil(destroy$)
    ).subscribe(pluginInfos => {
      plugins$.next(pluginInfos)
    })
    // const theme$ = new Observable<Theme>(subscriber => {
    //   currentTheme$.subscribe(data => {
    //     subscriber.next(data)
    //   })
    // })
    const locale$ = currentLocale$.pipe(
      map(locale => resolveLocale(locale)),
      distinctUntilChanged(),
      shareReplay(1)
    )
    // Plugin 取得的 theme：trendColor 為 'auto' 時依語系解析，讓所有 Plugin 的漲跌語意色一致
    const theme$ = combineLatest([currentTheme$, locale$]).pipe(
      map(([theme, locale]) => (theme.trendColor ?? 'auto') === 'auto'
        ? { ...theme, trendColor: resolveTrendColor(theme.trendColor, locale) }
        : theme),
      shareReplay(1)
    )
    const eventTrigger$ = new Subject<EventData>()

    // const event$ = new Observable<EventData>(subscriber => {
    //   eventTrigger$.subscribe((data) => {
    //     subscriber.next(data)
    //   })
    // })
    const event$ = eventTrigger$
      .asObservable()
      .pipe(
        share()
      )
    const _context: ChartContext<{}> = {
      root: element,
      svg: null,
      canvas: null,
      size$: size$,
      encoding$,
      seriesData$,
      gridData$,
      multivariateData$,
      graphData$,
      treeData$,
      plugins$,
      theme$,
      locale$,
      colorScale$,
      event$,
      eventTrigger$,
      _updateLayerElements: createLayerElementsUpdater({
        svgElement$,
        size$,
        pluginsInstance$,
        destroy$
      })
    }
    return _context
  })()

  // OrbCharts 自有的 container（root 的直接子元素，由 OrbCharts 建立及擁有）：
  // svg/canvas 為 position:absolute，需要一個 positioned ancestor 作為錨點，
  // 但 root 是使用者傳入的元素、不應修改它的樣式——
  // 因此在 root 底下建立 position:relative 的 container 來掛載 svg/canvas。
  // （container 本身高度為 0、不影響 root 的尺寸量測；destroy 時隨 root 清空一併移除）
  let orbContainer: HTMLDivElement | null = null
  const getOrbContainer = (): HTMLDivElement => {
    if (!orbContainer) {
      orbContainer = document.createElement('div')
      orbContainer.classList.add('orbcharts-container')
      orbContainer.style.position = 'relative'
      element.appendChild(orbContainer)
    }
    return orbContainer
  }

  // inject context into plugins
  let previousPlugins: PluginEntity<any, unknown, unknown>[] = []
  pluginsInstance$.pipe(takeUntil(destroy$)).subscribe(plugins => {
    // -- 清理被移除的 plugin --
    // setPlugins()/removePlugin() 換掉的舊 plugin，若沒有新 plugin 用相同
    // pluginId 重新呼叫 _updateLayerElements（例如從 GridPlot 換成
    // PartitionPlot 這種不同種類的切換），它的 layer 登記會一直留在
    // svgLayerInfo/canvasLayerInfo 裡、DOM 元素永遠不會被移除（同種類切換
    // 之所以看起來正常，只是因為新 plugin 用同一個 pluginId 重新登記，
    // 把舊登記蓋掉的副作用，並不是真的有清理機制）。這裡明確對每個「上一輪
    // 有、這一輪沒有」的 plugin 呼叫一次空的 _updateLayerElements 把它的
    // 登記清掉，並呼叫 destroy() 釋放其內部資源。
    const removedPlugins = previousPlugins.filter(prevPlugin => !plugins.includes(prevPlugin))
    removedPlugins.forEach(removedPlugin => {
      context._updateLayerElements(removedPlugin._elementType, removedPlugin._getId(), [])
      removedPlugin.destroy()
    })
    previousPlugins = plugins

    // -- 建立頂層 svg --
    // svg 與 canvas layer 皆掛在根 svg 底下（canvas layer 以 <foreignObject> 放入），
    // 依 layerIndex 交錯排列，因此只要有 plugin 就建立根 svg
    const hasPlugin = plugins.length > 0
    if (hasPlugin && !context.svg) {
      context.svg = createSVG('orbcharts-root-svg')
      getOrbContainer().appendChild(context.svg)
      svgElement$.next(context.svg)
    } else if (!hasPlugin && context.svg) {
      context.svg.remove()
      context.svg = null
      svgElement$.next(null)
    }

    // inject context
    plugins.forEach(plugin => {
      plugin._injectContext(context)
    })
  })

  combineLatest({
    size: context.size$,
    svg: svgElement$,
  }).pipe(
    debounceTime(0),
    filter(({ svg }) => !!svg),
    takeUntil(destroy$)
  ).subscribe(({ size, svg }) => {
    if (svg) {
      svg.setAttribute('width', size.width.toString())
      svg.setAttribute('height', size.height.toString())
    }
  })

  // context.size$.subscribe(size => {
  //   const svgGElement: SVGGElement | null = context.root.querySelector(`:scope > svg`)
  //   const canvasElement: HTMLCanvasElement | null = context.root.querySelector(`:scope > canvas`)
  //   if (svgGElement) {
  //     svgGElement.setAttribute('width', size.width.toString())
  //     svgGElement.setAttribute('height', size.height.toString())
  //   }
  //   if (canvasElement) {
  //     canvasElement.width = size.width
  //     canvasElement.height = size.height
  //   }
  // })

  // create chart instance
  return (() => {
    function resize (sizeConfig: SizeConfig) {
      sizeConfig$.next(sizeConfig)
    }
    function setData (data: RawData) {
      try {
        const { status, columnName, expectToBe } = dataValidator(data)
        if (status === 'error') {
          throw new Error(createValidatorErrorMessage({
            columnName,
            expectToBe,
            from: 'Chart.setData'
          }))
        } else if (status === 'warning') {
          console.warn(createValidatorWarningMessage({
            columnName,
            expectToBe,
            from: 'Chart.setData'
          }))
        }
      } catch (e) {
        // 不中斷資料流
        console.error(createOrbChartsErrorMessage(e))
      }
      rawData$.next(data)
    }
    // function setEncoding (partial: DeepPartial<Encoding>) {
    //   // deep-merge with default
    //   const currentEncoding = deepOverwrite(partial, defaultEncoding$.getValue())
    //   currentEncoding$.next(currentEncoding)
    // }
    function updateEncoding (patch: DeepPartial<Encoding>) {
      try {
        const { status, columnName, expectToBe } = encodingOptionsValidator(patch)
        if (status === 'error') {
          throw new Error(createValidatorErrorMessage({
            columnName,
            expectToBe,
            from: 'Chart.updateEncoding'
          }))
        } else if (status === 'warning') {
          console.warn(createValidatorWarningMessage({
            columnName,
            expectToBe,
            from: 'Chart.updateEncoding'
          }))
        }
      } catch (e) {
        // 不中斷資料流
        console.error(createOrbChartsErrorMessage(e))
      }
      // deep-merge with previous
      const newEncoding = deepOverwrite(currentEncoding$.getValue(), patch)
      // color.assign 是以名稱為 key 的物件，整個取代而不是合併（deepOverwrite 會略過原本不存在的 key）
      if (patch && patch.color && patch.color.assign !== undefined) {
        newEncoding.color = { ...newEncoding.color, assign: patch.color.assign as Encoding['color']['assign'] }
      }
      currentEncoding$.next(newEncoding)
    }
    function forceReplaceEncoding (full: Encoding) {
      // replace
      currentEncoding$.next(full)
    }
    function getEncoding () {
      return currentEncoding$.getValue()
    }
    function setPlugins (plugins: PluginEntity<any, unknown, unknown>[]) {
      try {  
        const { status, columnName, expectToBe } = pluginsValidator(plugins)
        if (status === 'error') {
          throw new Error(createValidatorErrorMessage({
            columnName,
            expectToBe,
            from: 'Chart.setPlugins'
          }))
        } else if (status === 'warning') {
          console.warn(createValidatorWarningMessage({
            columnName,
            expectToBe,
            from: 'Chart.setPlugins'
          }))
        }
      } catch (e) {
        // 不中斷資料流
        console.error(createOrbChartsErrorMessage(e))
      }
      // replace all
      pluginsInstance$.next(plugins)
    }
    function addPlugin (plugin: PluginEntity<any, unknown, unknown>) {
      try {
        const { status, columnName, expectToBe } = pluginsValidator([plugin])
        if (status === 'error') {
          throw new Error(createValidatorErrorMessage({
            columnName,
            expectToBe,
            from: 'Chart.addPlugin'
          }))
        } else if (status === 'warning') {
          console.warn(createValidatorWarningMessage({
            columnName,
            expectToBe,
            from: 'Chart.addPlugin'
          }))
        }
      } catch (e) {
        // 不中斷資料流
        console.error(createOrbChartsErrorMessage(e))
      }
      // add one
      pluginsInstance$.next([...pluginsInstance$.getValue(), plugin])
    }
    function removePlugin (id: string) {
      // remove one by id
      pluginsInstance$.next(pluginsInstance$.getValue().filter(plugin => plugin._getId() !== id))
    }
    // function setTheme (theme: DeepPartial<Theme>) {
    //   // replace all
    //   const currentTheme = deepOverwrite(defaultTheme$.getValue(), theme)
    //   previousTheme$.next(currentTheme)
    //   currentTheme$.next(currentTheme)
    // }
    function updateTheme (patch: DeepPartial<Theme>) {
      try {
        const { status, columnName, expectToBe } = themeOptionsValidator(patch)
        if (status === 'error') {
          throw new Error(createValidatorErrorMessage({
            columnName,
            expectToBe,
            from: 'Chart.updateTheme'
          }))
        } else if (status === 'warning') {
          console.warn(createValidatorWarningMessage({
            columnName,
            expectToBe,
            from: 'Chart.updateTheme'
          }))
        }
      } catch (e) {
        // 不中斷資料流
        console.error(createOrbChartsErrorMessage(e))
      }
      // deep-merge with previous
      const newTheme = deepOverwrite(currentTheme$.getValue(), patch)
      currentTheme$.next(newTheme)
    }
    function forceReplaceTheme (full: Theme) {
      // replace all
      // previousTheme$.next(full)
      currentTheme$.next(full)
    }
    function getTheme () {
      return currentTheme$.getValue()
    }
    function updateLocale (locale: 'auto' | string) {
      if (typeof locale !== 'string') {
        console.error(createOrbChartsErrorMessage(new Error(createValidatorErrorMessage({
          columnName: 'locale',
          expectToBe: "'auto' | string",
          from: 'Chart.updateLocale'
        }))))
        return
      }
      currentLocale$.next(locale)
    }
    function getLocale () {
      return resolveLocale(currentLocale$.getValue())
    }
    function destroy() {
      // context.svgSelection.remove()
      // context.canvasSelection.remove()
      destroy$.next(undefined)
      // 銷毀目前所有 plugin 實例——先前只有 setPlugins()/removePlugin() 換掉的
      // 「被移除」plugin 會呼叫 destroy()（見上方 pluginsInstance$.subscribe 的
      // removedPlugins 清理），destroy() 本身卻從未對「目前仍在使用中」的 plugin
      // 做同樣的事，導致每個 plugin 內部（createPlugin.ts）綁定 context$/
      // ShownLayerNameSet$ 的 render 訂閱在 chart 銷毀後依然存活，於下一個
      // instance 建立時與其競態（StrictMode 的掛載→清除→再掛載會 100% 觸發，
      // 一般情境下則是多圖表同時建立時偶發）。
      pluginsInstance$.getValue().forEach(plugin => plugin.destroy())
      // 清空 element 底下所有元素（含 OrbCharts 自有的 container）
      removeElementChildren(element)
      orbContainer = null
    }

    return {
      resize,
      setData,
      // setEncoding,
      updateEncoding,
      forceReplaceEncoding,
      getEncoding,
      setPlugins,
      addPlugin,
      removePlugin,
      // setTheme,
      updateTheme,
      forceReplaceTheme,
      getTheme,
      updateLocale,
      getLocale,
      destroy,
      context
    }
  })()
}