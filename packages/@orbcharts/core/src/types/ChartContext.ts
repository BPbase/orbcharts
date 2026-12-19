import type { Observable, Subject } from 'rxjs'
import type {
  RawData,
  Encoding,
  ModelData,
  PluginInfo,
  Theme,
  EventData,
  LayerInfo,
  ModelType,
} from './index'

export interface Size {
  width: number
  height: number
}

/**
 * 依數值上色（encoding.color.by: 'value'）的色階資訊，供 Legend 繪製連續色條
 */
export interface ColorScaleInfo {
  scale: 'sequential' | 'diverging'
  midpoint: number
  /** 目前色彩模式（light / dark）下的色票 */
  colors: string[]
  /** 各資料模型、各 dataset 的數值範圍（只有被 Plugin 使用的資料模型才會有值） */
  domains: Partial<Record<ModelType, [number, number][]>>
}

// 定義可擴展的 context 類型 - 只包含新增的欄位
export interface ContextExtension {
  // 只能添加新的欄位，不能修改現有的 ChartContext
  [key: string]: Observable<any> | Subject<any> | Function | any
}

export type ChartContext<ExtendContext extends ContextExtension> = {
  // svgSelection: d3.Selection<SVGGElement, unknown, HTMLElement, any>
  // canvasSelection: d3.Selection<HTMLCanvasElement, unknown, HTMLElement, any>
  root: HTMLElement | Element
  svg: SVGElement | null
  /**
   * @deprecated canvas layer 已改為以 <foreignObject> 放在根 svg（context.svg）中，不再建立根 canvas，此欄位固定為 null。
   * canvas layer 請使用 setup 傳入的 canvas 元素。
   */
  canvas: HTMLCanvasElement | null
  // rawData$: Observable<RawData>
  encoding$: Observable<Encoding>
  seriesData$: Observable<ModelData<'series'>[]>
  gridData$: Observable<ModelData<'grid'>[]>
  multivariateData$: Observable<ModelData<'multivariate'>[]>
  graphData$: Observable<ModelData<'graph'>[]>
  treeData$: Observable<ModelData<'tree'>[]>
  plugins$: Observable<readonly PluginInfo[]>
  theme$: Observable<Theme>
  /** 解析後的語系（BCP 47 語系標籤；'auto' 已解析為實際語系） */
  locale$: Observable<string>
  /** encoding.color.by 為 'value' 時的色階資訊，其他情況為 null */
  colorScale$: Observable<ColorScaleInfo | null>
  event$: Observable<EventData>
  eventTrigger$: Subject<EventData>
  size$: Observable<Size>
  // 更新 layer 元素：svg layer 回傳 <g>，canvas layer 回傳 <canvas>（以 <foreignObject> 放在根 svg 中）；
  // elementType 為 layer 未指定類型時的預設值
  _updateLayerElements: <ElementType extends "svg" | "canvas">(elementType: ElementType, fromPluginName: string, fetchLayerInfo: LayerInfo[]) => Record<string, SVGGElement | HTMLCanvasElement>
} & ExtendContext

/** @deprecated 請改用 ContextExtension。 */
export type ExtendableContext = ContextExtension
