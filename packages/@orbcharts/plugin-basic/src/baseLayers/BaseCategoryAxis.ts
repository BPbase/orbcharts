import { directPanUpdates } from '../utils/directPan'
import * as d3 from 'd3'
import {
  combineLatest,
  debounceTime,
  switchMap,
  distinctUntilChanged,
  of,
  first,
  map,
  takeUntil,
  shareReplay,
  Observable,
  Subject } from 'rxjs'
import type { ColorType, Theme } from '@orbcharts/core'
import type {
  ComputedData,
  ContainerPositionScaled,
  ComputedDatumGrid,
  TransformData,
  ValueAxis,
  ReversibleCategoryAxis,
  GraphicStyles,
  AxisPosition,
  Padding,
  Layout,
} from '../types'
import type { BaseLayerFn } from '../types/BaseLayer'
import { parseTickFormatValue, getTickTextTransform } from '../utils/d3Utils'
import { getColor, createClassName } from '../utils/orbchartsUtils'
import { renderTspansOnAxis } from '../utils/d3Graphics'
import { axisRequiredPadding, labelOverflowPaddingObservable, combineRequiredPaddingObservable } from '../utils/requiredPadding'
import { resolveCategoryTicks, resolveDeprecatedNull } from '../utils/autoTicks'
import type { GridCategoryScale } from '../utils/continuousTime'
import { continuousTimeTicks, resolveTimeCategoryTicks } from '../utils/timeTicks'
import type { TimeTicksEvery } from '../utils/timeTicks'
import type { DateFormat } from '../types/PluginParams'

export interface BaseCategoryAxisParams {
    title: string;
    titleOffset: [number, number];
    titleColorType: ColorType;
    axisLineVisible: boolean;
    axisLineColorType: ColorType;
    /**
     * 刻度：'all' 顯示全部、'auto' 空間不足時減少數量、number 指定數量。null 已不建議使用（視同 'auto'）。
     * 類別為時間（encoding.category.type 'time'）時，'auto' 依時間單位（年、月、日…）選擇刻度，
     * 也可以用 { every: 'month', step?: number } 指定時間間隔
     */
    ticks: number | 'auto' | 'all' | TimeTicksEvery | null;
    /**
     * 刻度文字格式：'auto'（預設）文字類別原樣顯示、時間類別依刻度單位與語系顯示日期；
     * 文字類別可用 d3-format 字串或函式（參數為類別名稱）；
     * 時間類別可用 DateFormat（d3-time-format 字串、Intl.DateTimeFormatOptions 或函式，函式參數為 Date）
     */
    tickFormat: 'auto' | string | Intl.DateTimeFormatOptions | ((text: any) => string | d3.NumberValue);
    tickLineVisible: boolean;
    tickPadding: number;
    tickFullLine: boolean;
    tickLineDashArray: string;
    tickColorType: ColorType;
    /** 刻度文字旋轉角度；'auto' 為空間不足時自動旋轉（ticks 為 'auto' 時改以減少數量處理，視為 0） */
    tickTextRotate: number | 'auto';
    tickTextColorType: ColorType;
}

// 解析 'auto' 後實際使用的參數
interface ResolvedCategoryAxisParams extends Omit<BaseCategoryAxisParams, 'tickTextRotate'> {
  tickTextRotate: number
  // 實際顯示的刻度（類別索引）
  tickValues: number[]
  // 時間類別：每個類別索引的刻度文字（不是刻度的為空字串）；文字類別為 null
  continuousLabels?: Map<number, string>
  timeTickLabels: string[] | null
}

// 類別軸比例尺的範圍（類別索引，含 scalePadding）
function getCategoryScaleDomain (categoryAxis: ReversibleCategoryAxis, computedData: ComputedData<'grid'>): [number, number] {
  const categoryMax = computedData[0] ? computedData[0].length - 1 : 0
  const categoryScaleDomainMin = categoryAxis.scaleDomain[0] - categoryAxis.scalePadding
  const categoryScaleDomainMax = categoryAxis.scaleDomain[1] === 'max'
    ? categoryMax + categoryAxis.scalePadding
    : categoryAxis.scaleDomain[1] as number + categoryAxis.scalePadding
  return [categoryScaleDomainMin, categoryScaleDomainMax]
}

interface BaseCategoryAxisContext {
  selection: d3.Selection<any, unknown, any, unknown>
  pluginName: string
  layerName: string
  computedData$: Observable<ComputedData<'grid'>>
  baseCategoryAxisParams$: Observable<BaseCategoryAxisParams>
  categoryAxis$: Observable<GridCategoryScale>
  valueAxis$: Observable<ValueAxis>
  theme$: Observable<Theme>
  styles$: Observable<GraphicStyles>
  gridAxesTransform$: Observable<TransformData>
  gridAxesReverseTransform$: Observable<TransformData>
  gridAxesSize$: Observable<{
    width: number;
    height: number;
  }>
  gridContainerPosition$: Observable<ContainerPositionScaled[]>
  isSeriesSeprate$: Observable<boolean>
  fontSizePx$: Observable<number>
  // Optional: when provided, overrides reading position from axis objects
  categoryAxisPosition$?: Observable<AxisPosition>
  valueAxisPosition$?: Observable<AxisPosition>
  // Optional: 回報此軸（刻度與軸標題）需要的留白，供 plugin 自動調整 layout
  onRequiredPaddingChange?: (padding: Padding) => void
  // Optional: 繪圖區 layout（selection 的原點即繪圖區左上角），用於量測軸標題超出繪圖區的距離
  layout$?: Observable<Layout>
  // Optional: 回報刻度文字的排版（角度、對齊、位置），layer 關閉時由呼叫端回報 null
  onTickLabelLayoutChange?: (layout: CategoryAxisTickLabelLayout) => void
  // Optional: 圖表語系（時間類別的日期格式），未提供時為 'en-US'
  locale$?: Observable<string>
}

interface TextAlign {
  textAnchor: "start" | "middle" | "end"
  dominantBaseline: "middle" | "auto" | "hanging"
}

/**
 * 類別軸刻度文字的排版（相對於刻度點，位於軸的座標系中），
 * 供其他 Layer（如 CategoryGuide）以相同的位置、角度與對齊方式繪製文字，例如蓋住軸上的刻度文字
 */
export interface CategoryAxisTickLabelLayout {
  // 實際使用的旋轉角度（tickTextRotate 為 'auto' 時為解析後的角度）
  rotate: number
  textAnchor: TextAlign['textAnchor']
  dominantBaseline: TextAlign['dominantBaseline']
  // 文字錨點相對於刻度點的位置（亦為旋轉中心）
  textX: number
  textY: number
  // 刻度文字實際使用的字型（d3 axis 會在軸群組設定 font-family）
  fontFamily: string
}

// 刻度文字錨點相對於刻度點的位置（同 d3.axisTop 的配置：文字位於 y = -(max(tickSize, 0) + tickPadding)）
function calcTickTextPosition (params: { tickPadding: number, tickFullLine: boolean }, categoryAxisPosition: AxisPosition, gridAxesHeight: number) {
  let tickPadding = 0
  let textX = 0
  if (categoryAxisPosition === 'left') {
    tickPadding = 0
    textX = - params.tickPadding
  } else if (categoryAxisPosition === 'right') {
    tickPadding = 0
    textX = params.tickPadding
  } else if (categoryAxisPosition === 'bottom') {
    tickPadding = params.tickFullLine == true
      ? - params.tickPadding
      : - params.tickPadding - defaultTickSize
  } else if (categoryAxisPosition === 'top') {
    tickPadding = params.tickFullLine == true
      ? params.tickPadding
      : params.tickPadding - defaultTickSize
  }
  const tickSize = params.tickFullLine == true
    ? - gridAxesHeight
    : defaultTickSize
  const textY = -(Math.max(tickSize, 0) + tickPadding)
  return { tickPadding, tickSize, textX, textY }
}

interface GroupLabelData {
  text: string
  textArr: string[]
}

// const pluginName = 'GroupAxis'
// const containerClassName = createClassName(pluginName, 'container')
// const xAxisGClassName = createClassName(pluginName, 'xAxisG')
// const xAxisClassName = createClassName(pluginName, 'xAxis')
// const categoryLabelClassName = createClassName(pluginName, 'categoryLabel')
const defaultTickSize = 6

function createGroupLabelData (categoryLabels: string[], tickFormat: BaseCategoryAxisParams['tickFormat']): GroupLabelData[] {
  return categoryLabels.map((_text, i) => {
    // 'auto'：文字類別原樣顯示；物件格式（Intl 日期選項）只用於時間類別，文字類別同樣原樣顯示
    const text = tickFormat === 'auto' || (tickFormat && typeof tickFormat === 'object')
      ? String(_text ?? '')
      : parseTickFormatValue(_text, tickFormat as string | ((text: any) => string | d3.NumberValue))
    const textArr = typeof text === 'string' ? text.split('\n') : [text]
    
    return {
      text,
      textArr
    }
  })
}

function renderAxisLabel ({ selection, categoryLabelClassName, baseCategoryAxisParams, axisLabelAlign, gridAxesSize, categoryAxisPosition, valueAxisPosition, categoryAxisLabel, styles, theme, textReverseTransform }: {
  selection: d3.Selection<SVGGElement, any, any, any>,
  categoryLabelClassName: string
  baseCategoryAxisParams: ResolvedCategoryAxisParams
  axisLabelAlign: TextAlign
  gridAxesSize: { width: number, height: number }
  categoryAxisPosition: AxisPosition
  valueAxisPosition: AxisPosition
  categoryAxisLabel: string
  styles: GraphicStyles
  theme: Theme
  textReverseTransform: string
}) {
  
  const offsetX = baseCategoryAxisParams.tickPadding + baseCategoryAxisParams.titleOffset[0]
  const offsetY = baseCategoryAxisParams.tickPadding + baseCategoryAxisParams.titleOffset[1]
  let labelX = 0
  let labelY = 0
  if (categoryAxisPosition === 'bottom') {
    labelY = offsetY
    if (valueAxisPosition === 'left') {
      labelX = offsetX
    } else if (valueAxisPosition === 'right') {
      labelX = - offsetX
    }
  } else if (categoryAxisPosition === 'top') {
    labelY = - offsetY
    if (valueAxisPosition === 'left') {
      labelX = offsetX
    } else if (valueAxisPosition === 'right') {
      labelX = - offsetX
    }
  } else if (categoryAxisPosition === 'left') {
    labelX = - offsetX
    if (valueAxisPosition === 'bottom') {
      labelY = - offsetY
    } else if (valueAxisPosition === 'top') {
      labelY = offsetY
    }
  } else if (categoryAxisPosition === 'right') {
    labelX = offsetX
    if (valueAxisPosition === 'bottom') {
      labelY = - offsetY
    } else if (valueAxisPosition === 'top') {
      labelY = offsetY
    }
  }

  const axisLabelSelection = selection
    .selectAll<SVGGElement, ResolvedCategoryAxisParams>(`g.${categoryLabelClassName}`)
    .data([baseCategoryAxisParams])
    .join('g')
    .classed(categoryLabelClassName, true)
    .each((d, i, g) => {
      const text = d3.select(g[i])
        .selectAll<SVGTextElement, ResolvedCategoryAxisParams>('text')
        .data([d])
        .join(
          enter => {
            return enter
              .append('text')
              .style('font-weight', 'bold')
          },
          update => update,
          exit => exit.remove()
        )
        .attr('text-anchor', axisLabelAlign.textAnchor)
        .attr('dominant-baseline', axisLabelAlign.dominantBaseline)
        .attr('font-size', theme.fontSize)
        .style('fill', getColor(baseCategoryAxisParams.titleColorType, theme))
        .style('transform', textReverseTransform)
        // 偏移使用 x, y 而非 transform 才不會受到外層 scale 變形影響
        .attr('x', labelX)
        .attr('y', labelY)
        .text(d => categoryAxisLabel)
    })
    .attr('transform', d => `translate(${gridAxesSize.width}, 0)`)
    // .attr('transform', d => `translate(${gridAxesSize.width + d.tickPadding + baseCategoryAxisParams.titleOffset[0]}, ${- d.tickPadding - baseCategoryAxisParams.titleOffset[1]})`)

}

function renderAxis ({ directPan, viewportDuration, selection, xAxisClassName, baseCategoryAxisParams, tickTextAlign, gridAxesSize, categoryAxisPosition, categoryScale, categoryScaleDomain, categoryLabelData, textReverseTransform, theme, fontSizePx }: {
  directPan: boolean
  viewportDuration: number
  selection: d3.Selection<SVGGElement, any, any, any>,
  xAxisClassName: string
  baseCategoryAxisParams: ResolvedCategoryAxisParams
  tickTextAlign: TextAlign
  gridAxesSize: { width: number, height: number }
  categoryAxisPosition: AxisPosition
  categoryScale: d3.ScaleLinear<number, number>
  categoryScaleDomain: number[]
  categoryLabelData: GroupLabelData[]
  textReverseTransform: string
  theme: Theme
  fontSizePx: number
}) {

  const xAxisSelection = selection
    .selectAll<SVGGElement, ResolvedCategoryAxisParams>(`g.${xAxisClassName}`)
    .data([baseCategoryAxisParams])
    .join('g')
    .classed(xAxisClassName, true)


  // 刻度文字偏移
  const { tickPadding, tickSize, textX } = calcTickTextPosition(baseCategoryAxisParams, categoryAxisPosition, gridAxesSize.height)

  // 設定X軸刻度
  const xAxis = d3.axisTop<number>(categoryScale)
    .scale(categoryScale)
    .tickValues(baseCategoryAxisParams.tickValues) // 已依 ticks 參數（含 'auto'）解析出要顯示的類別索引
    .tickSize(tickSize)
    .tickSizeOuter(0)
    .tickFormat((categoryIndex: number) => {
      // 用index對應到categoryLabel
      // const categoryLabel = categoryLabels[categoryIndex] ?? '' // 非整數index不顯示
      // return parseTickFormatValue(categoryLabel, baseCategoryAxisParams.tickFormat)
      return baseCategoryAxisParams.continuousLabels?.get(categoryIndex) ?? categoryLabelData[categoryIndex]?.text ?? ''
    })
    .tickPadding(tickPadding)

  const formatTicks = () => {
    xAxisSelection
      .selectAll<SVGTextElement, number>('.tick text')
      .each((categoryIndex: number, i, n) => {
        const textArr = baseCategoryAxisParams.continuousLabels?.get(categoryIndex)?.split('\n') ?? categoryLabelData[categoryIndex]?.textArr ?? []

        // 將原本單行文字改為多行文字
        renderTspansOnAxis(d3.select(n[i]), {
          textArr,
          textSizePx: fontSizePx,
          categoryAxisPosition: categoryAxisPosition,
          isContainerRotated: true
        })
      })
  }
  if (directPan) {
    xAxisSelection.selectAll('*').interrupt()
    xAxisSelection.interrupt().call(xAxis)
    formatTicks()
  } else {
    xAxisSelection.transition().duration(viewportDuration).ease(d3.easeLinear).call(xAxis).on('end', formatTicks)
  }

  xAxisSelection.selectAll('line')
    .style('fill', 'none')
    .style('stroke', baseCategoryAxisParams.tickLineVisible == true ? getColor(baseCategoryAxisParams.tickColorType, theme) : 'none')
    .style('stroke-dasharray', baseCategoryAxisParams.tickLineDashArray)
    .style('vector-effect', 'non-scaling-stroke') // 避免 scale 導致線條變形
    .attr('pointer-events', 'none')

  xAxisSelection.selectAll('path')
    .style('fill', 'none')
    .style('stroke', baseCategoryAxisParams.axisLineVisible == true ? getColor(baseCategoryAxisParams.axisLineColorType, theme) : 'none')
    .style('shape-rendering', 'crispEdges')

  const xText = xAxisSelection.selectAll<SVGTextElement, ResolvedCategoryAxisParams>('text')
    // .style('font-family', 'sans-serif')
    .attr('font-size', theme.fontSize)
    // .style('font-weight', 'bold')
    .attr('fill', getColor(baseCategoryAxisParams.tickTextColorType, theme))
    .attr('text-anchor', tickTextAlign.textAnchor)
    .attr('dominant-baseline', tickTextAlign.dominantBaseline)
    .attr('x', textX)
    // 以文字錨點為中心旋轉：d3.axisTop 的文字位於 y = -(max(tickSize, 0) + tickPadding)
    .style('transform', getTickTextTransform(
      textReverseTransform,
      baseCategoryAxisParams.tickTextRotate,
      textX,
      -(Math.max(tickSize, 0) + tickPadding)
    ))
  
  // 抵消掉預設的偏移
  // if (fullDataFormatter.categoryAxis.position === 'left' || fullDataFormatter.categoryAxis.position === 'right') {
    xText.attr('dy', 0)
  // }
    
  return xAxisSelection
}


export const createBaseCategoryAxis: BaseLayerFn<BaseCategoryAxisContext> = (({
  selection,
  pluginName,
  layerName,
  computedData$,
  baseCategoryAxisParams$: rawBaseCategoryAxisParams$,
  categoryAxis$,
  valueAxis$,
  theme$,
  styles$,
  gridAxesTransform$,
  gridAxesReverseTransform$,
  gridAxesSize$,
  gridContainerPosition$,
  isSeriesSeprate$,
  fontSizePx$,
  categoryAxisPosition$: _categoryAxisPosition$,
  valueAxisPosition$: _valueAxisPosition$,
  onRequiredPaddingChange,
  layout$,
  onTickLabelLayoutChange,
  locale$ = of('en-US'),
}) => {
  
  const destroy$ = new Subject()

  // Derive effective axis positions: use provided observables if available,
  // otherwise fall back to reading from axis objects (backward compat)
  const effectiveCategoryAxisPosition$: Observable<AxisPosition> = _categoryAxisPosition$
    ?? categoryAxis$.pipe(map(ca => ((ca as any).position ?? 'bottom') as AxisPosition))

  const effectiveValueAxisPosition$: Observable<AxisPosition> = _valueAxisPosition$
    ?? valueAxis$.pipe(map(va => ((va as any).position ?? 'left') as AxisPosition))

  // 實際使用的參數：解析 ticks / tickTextRotate 的 'auto'，依軸長決定要顯示的刻度與旋轉角度
  // （刻度數量與角度取決於軸長，旋轉影響的是軸的厚度，屬於另一個方向，不會與自動留白互相觸發）
  const baseCategoryAxisParams$: Observable<ResolvedCategoryAxisParams> = combineLatest({
    params: rawBaseCategoryAxisParams$,
    computedData: computedData$,
    categoryAxis: categoryAxis$,
    gridAxesSize: gridAxesSize$,
    fontSizePx: fontSizePx$,
    categoryAxisPosition: effectiveCategoryAxisPosition$,
    gridContainerPosition: gridContainerPosition$,
    locale: locale$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0),
    map(data => {
      const isVerticalAxis = data.categoryAxisPosition === 'left' || data.categoryAxisPosition === 'right'
      // 多個 container（如 separateSeries）時整張圖依 container 縮小繪製，但刻度文字不縮放，
      // 因此以縮放後的實際軸長判斷刻度文字是否重疊
      const containerScale = data.gridContainerPosition[0]?.scale ?? [1, 1]
      const axisLength = data.gridAxesSize.width * (isVerticalAxis ? containerScale[1] : containerScale[0])
      const ticks = resolveDeprecatedNull(data.params.ticks, `${pluginName}.${layerName}`, 'ticks')

      // 時間類別（encoding.category.type 'time'）：依時間單位選擇刻度，標籤依刻度單位與語系格式化
      const firstSeries = data.computedData[0] ?? []
      const times = firstSeries.map(d => (d as any).categoryTime ?? null) as (number | null)[]
      if (data.categoryAxis.scaleType === 'time') {
        const { values, labels } = continuousTimeTicks(times, getCategoryScaleDomain(data.categoryAxis, data.computedData),
          ticks, axisLength, data.params.tickFormat as DateFormat, data.locale)
        return { ...data.params, tickValues: values, timeTickLabels: labels,
          continuousLabels: new Map(values.map((t, i) => [t, labels[i]])), tickTextRotate: data.params.tickTextRotate === 'auto' ? 0 : data.params.tickTextRotate }
      }
      if (times.some(time => time !== null)) {
        const result = resolveTimeCategoryTicks({
          ticks,
          rotate: data.params.tickTextRotate,
          scaleDomain: getCategoryScaleDomain(data.categoryAxis, data.computedData),
          times,
          axisLength,
          fontSizePx: data.fontSizePx,
          isVerticalAxis,
          format: data.params.tickFormat as DateFormat,
          locale: data.locale
        })
        const timeTickLabels = times.map(() => '')
        result.tickValues.forEach((index, i) => {
          timeTickLabels[index] = result.labels[i]
        })
        return {
          ...data.params,
          tickTextRotate: result.rotate,
          tickValues: result.tickValues,
          timeTickLabels
        }
      }

      // 時間間隔寫法只適用於時間類別，文字類別視同 'auto'
      const categoryLabels = (data.computedData[0] ?? []).map(d => d.category)
      const labelTexts = createGroupLabelData(categoryLabels, data.params.tickFormat).map(d => d.textArr.join('\n'))
      const { tickValues, rotate } = resolveCategoryTicks({
        ticks: typeof ticks === 'object' ? 'auto' : ticks,
        rotate: data.params.tickTextRotate,
        scaleDomain: getCategoryScaleDomain(data.categoryAxis, data.computedData),
        labelTexts,
        axisLength,
        fontSizePx: data.fontSizePx,
        isVerticalAxis
      })
      return {
        ...data.params,
        tickTextRotate: rotate,
        tickValues,
        timeTickLabels: null
      }
    }),
    shareReplay(1)
  )

  const containerClassName = createClassName(pluginName, layerName, 'container')
  const xAxisGClassName = createClassName(pluginName, layerName, 'xAxisG')
  const xAxisClassName = createClassName(pluginName, layerName, 'xAxis')
  const categoryLabelClassName = createClassName(pluginName, layerName, 'categoryLabel')

  const containerSelection$ = combineLatest({
    computedData: computedData$.pipe(
      distinctUntilChanged((a, b) => {
        // 只有當series的數量改變時，才重新計算
        return a.length === b.length
      }),
    ),
    isSeriesSeprate: isSeriesSeprate$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async (d) => d),
    map(data => {
      return data.isSeriesSeprate
        // series分開的時候顯示各別axis
        ? data.computedData
        // series合併的時候只顯示第一個axis
        : [data.computedData[0]]
    }),
    map((computedData, i) => {
      return selection
        .selectAll<SVGGElement, ComputedDatumGrid[]>(`g.${containerClassName}`)
        .data(computedData, d => (d && d[0]) ? d[0].seriesIndex : i)
        .join('g')
        .classed(containerClassName, true)
    })
  )

  const axisSelection$ = containerSelection$.pipe(
    takeUntil(destroy$),
    map((containerSelection, i) => {
      return containerSelection
        .selectAll<SVGGElement, ComputedDatumGrid[]>(`g.${xAxisGClassName}`)
        .data([xAxisGClassName])
        .join('g')
        .classed(xAxisGClassName, true)
    })
  )

  combineLatest({
    containerSelection: containerSelection$,
    gridContainerPosition: gridContainerPosition$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    data.containerSelection
      .attr('transform', (d, i) => {
        const gridContainerPosition = data.gridContainerPosition[i] ?? data.gridContainerPosition[0]
        const translate = gridContainerPosition.translate
        const scale = gridContainerPosition.scale
        return `translate(${translate[0]}, ${translate[1]}) scale(${scale[0]}, ${scale[1]})`
      })
      // .attr('opacity', 0)
      // .transition()
      // .attr('opacity', 1)
  })

  combineLatest({
    axisSelection: axisSelection$,
    gridAxesTransform: gridAxesTransform$,
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    data.axisSelection
      .style('transform', data.gridAxesTransform.value)
      // .attr('opacity', 0)
      // .transition()
      // .attr('opacity', 1)
      
  })


  // const gridAxesSize$ = gridAxisSizeObservable({
  //   fullDataFormatter$,
  //   layout$
  // })

    
  // const tickTextFormatter$ = fullDataFormatter$
  //   .pipe(
  //     map(d => {
  //       return d.seriesDirection === 'row' ? d.columnLabelFormat : d.rowLabelFormat
  //     })
  //   )

  // const textReverseTransform$: Observable<string> = new Observable(subscriber => {
  //   combineLatest({
  //     params: baseCategoryAxisParams$,
  //     gridAxesTransform: gridAxesTransform$
  //   }).pipe(
  //     takeUntil(destroy$),
  //     // 轉換後會退訂前一個未完成的訂閱事件，因此可以取到「同時間」最後一次的訂閱事件
  //     switchMap(async (d) => d),
  //   ).subscribe(data => {

  //     const transformData = Object.assign({}, data.gridAxesTransform)

  //     const value = getAxesTransformValue({
  //       translate: [0, 0],
  //       scale: [transformData.scale[0] * -1, transformData.scale[1] * -1],
  //       rotate: transformData.rotate * -1 + data.params.tickTextRotate,
  //       rotateX: transformData.rotateX * -1,
  //       rotateY: transformData.rotateY * -1
  //     })

  //     subscriber.next(value)
  //   })
  // })
  // const reverseTransform$: Observable<TransformData> = gridAxesTransform$.pipe(
  //   takeUntil(destroy$),
  //   map(d => {
  //     const translate: [number, number] = [d.translate[0] * -1, d.translate[1] * -1]
  //     const scale: [number, number] = [d.scale[0] * -1, d.scale[1] * -1]
  //     const rotate = d.rotate * -1
  //     const rotateX = d.rotateX * -1
  //     const rotateY = d.rotateY * -1
  //     return {
  //       translate,
  //       scale,
  //       rotate,
  //       rotateX,
  //       rotateY,
  //       value: ''
  //     }
  //   }),
  // )
  const textReverseTransform$ = combineLatest({
    gridAxesReverseTransform: gridAxesReverseTransform$,
    gridContainerPosition: gridContainerPosition$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async (d) => d),
    map(data => {
      // const axisReverseTranslateValue = `translate(${data.gridAxesReverseTransform.translate[0]}px, ${data.gridAxesReverseTransform.translate[1]}px)`
      const axesRotateXYReverseValue = `rotateX(${data.gridAxesReverseTransform.rotateX}deg) rotateY(${data.gridAxesReverseTransform.rotateY}deg)`
      const axesRotateReverseValue = `rotate(${data.gridAxesReverseTransform.rotate}deg)`
      const containerScaleReverseValue = `scale(${1 / data.gridContainerPosition[0].scale[0]}, ${1 / data.gridContainerPosition[0].scale[1]})`
      // 必須按照順序（先抵消外層rotate，再抵消最外層scale）
      return `${axesRotateXYReverseValue} ${axesRotateReverseValue} ${containerScaleReverseValue}`
    }),
    distinctUntilChanged()
  )

  // 使用pointScale計算非連續性比例尺
  // const categoryScale$: Observable<d3.ScalePoint<string>> = new Observable(subscriber => {
  //   combineLatest({
  //     fullDataFormatter: fullDataFormatter$,
  //     gridAxesSize: gridAxesSize$,
  //     computedData: computedData$
  //   }).pipe(
  //     takeUntil(destroy$),
  //     switchMap(async (d) => d),
  //   ).subscribe(data => {
  //     const categoryMin = 0
  //     const categoryMax = data.computedData[0] ? data.computedData[0].length - 1 : 0
  //     const categoryScaleDomainMin = data.fullDataFormatter.categoryAxis.scaleDomain[0] === 'auto'
  //       ? categoryMin - data.fullDataFormatter.categoryAxis.scalePadding
  //       : data.fullDataFormatter.categoryAxis.scaleDomain[0] as number - data.fullDataFormatter.categoryAxis.scalePadding
  //     const categoryScaleDomainMax = data.fullDataFormatter.categoryAxis.scaleDomain[1] === 'auto'
  //       ? categoryMax + data.fullDataFormatter.categoryAxis.scalePadding
  //       : data.fullDataFormatter.categoryAxis.scaleDomain[1] as number + data.fullDataFormatter.categoryAxis.scalePadding
      
  //     const categoryLength = data.computedData[0]
  //       ? data.computedData[0].length
  //       : 0

  //     let _labels = (data.computedData[0] ?? []).map(d => d.categoryLabel)

  //     const axisLabels = new Array(categoryLength).fill(0)
  //       .map((d, i) => {
  //         return _labels[i] != null
  //           ? _labels[i]
  //           : String(i) // 沒有label則用序列號填充
  //       })
  //       .filter((d, i) => {
  //         return i >= categoryScaleDomainMin && i <= categoryScaleDomainMax
  //       })

      
  //     const padding = data.fullDataFormatter.categoryAxis.scalePadding
      
  //     const categoryScale = createLabelToAxisScale({
  //       axisLabels,
  //       axisWidth: data.gridAxesSize.width,
  //       padding
  //     })

  //     subscriber.next(categoryScale)
  //   })
  // })

  const categoryScaleDomain$ = combineLatest({
    categoryAxis: categoryAxis$,
    valueAxis: valueAxis$,
    gridAxesSize: gridAxesSize$,
    computedData: computedData$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async (d) => d),
    map(data => getCategoryScaleDomain(data.categoryAxis, data.computedData)),
    shareReplay(1)
  )

  const categoryScale$ = combineLatest({
    categoryScaleDomain: categoryScaleDomain$,
    gridAxesSize: gridAxesSize$,
    categoryAxis: categoryAxis$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async (d) => d),
    map(data => {
      const reverse = data.categoryAxis.reverse ?? false
      const categoryScale: d3.ScaleLinear<number, number> = d3.scaleLinear()
        .domain(data.categoryScaleDomain)
        .range(reverse ? [data.gridAxesSize.width, 0] : [0, data.gridAxesSize.width])
      return categoryScale
    })
  )

  const categoryLabels$ = computedData$.pipe(
    map(computedData => (computedData[0] ?? []).map(d => d.category))
  )

  const tickTextAlign$: Observable<TextAlign> = combineLatest({
    categoryAxisPosition: effectiveCategoryAxisPosition$,
    baseCategoryAxisParams: baseCategoryAxisParams$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async (d) => d),
    map(data => {
      let textAnchor: 'start' | 'middle' | 'end' = 'middle'
      let dominantBaseline: 'auto' | 'middle' | 'hanging' = 'hanging'

      if (data.categoryAxisPosition === 'bottom') {
        // 旋轉時以文字末端（逆時針）或開頭（順時針）對齊刻度，讓文字往軸外側延伸
        textAnchor = data.baseCategoryAxisParams.tickTextRotate < 0
          ? 'end'
          : data.baseCategoryAxisParams.tickTextRotate > 0
            ? 'start'
            : 'middle'
        dominantBaseline = 'hanging'
      } else if (data.categoryAxisPosition === 'top') {
        textAnchor = data.baseCategoryAxisParams.tickTextRotate < 0
          ? 'start'
          : data.baseCategoryAxisParams.tickTextRotate > 0
            ? 'end'
            : 'middle'
        dominantBaseline = 'auto'
      } else if (data.categoryAxisPosition === 'left') {
        textAnchor = 'end'
        dominantBaseline = 'middle'
      } else if (data.categoryAxisPosition === 'right') {
        textAnchor = 'start'
        dominantBaseline = 'middle'
      }
      return {
        textAnchor,
        dominantBaseline
      }
    })
  )

  const axisLabelAlign$: Observable<TextAlign> = combineLatest({
    categoryAxisPosition: effectiveCategoryAxisPosition$,
    valueAxisPosition: effectiveValueAxisPosition$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0),
    map(data => {
      let textAnchor: 'start' | 'middle' | 'end' = 'start'
      let dominantBaseline: 'auto' | 'middle' | 'hanging' = 'hanging'

      if (data.categoryAxisPosition === 'bottom') {
        dominantBaseline = 'hanging'
      } else if (data.categoryAxisPosition === 'top') {
        dominantBaseline = 'auto'
      } else if (data.categoryAxisPosition === 'left') {
        textAnchor = 'end'
      } else if (data.categoryAxisPosition === 'right') {
        textAnchor = 'start'
      }
      if (data.valueAxisPosition === 'left') {
        textAnchor = 'start'
      } else if (data.valueAxisPosition === 'right') {
        textAnchor = 'end'
      } else if (data.valueAxisPosition === 'bottom') {
        dominantBaseline = 'auto'
      } else if (data.valueAxisPosition === 'top') {
        dominantBaseline = 'hanging'
      }
      return {
        textAnchor,
        dominantBaseline
      }
    })
  )

  const categoryLabelData$ = combineLatest({
    categoryLabels: categoryLabels$,
    baseCategoryAxisParams: baseCategoryAxisParams$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async (d) => d),
    map(data => {
      const { timeTickLabels, tickFormat } = data.baseCategoryAxisParams
      if (timeTickLabels) {
        return timeTickLabels.map(text => ({ text, textArr: text ? text.split('\n') : [] }))
      }
      return createGroupLabelData(data.categoryLabels, tickFormat)
    })
  )

  // 計算刻度需要的留白：以「所有」類別標籤計算（不受 zoom 影響，避免縮放時繪圖區抖動），
  // 與軸長無關，因此不依賴 layout
  // 軸標題繪製完成通知（用於量測軸標題佔用的空間）
  const labelRendered$ = new Subject<void>()

  if (onRequiredPaddingChange) {
    const tickRequiredPadding$ = combineLatest({
      categoryLabelData: categoryLabelData$,
      baseCategoryAxisParams: baseCategoryAxisParams$,
      categoryAxisPosition: effectiveCategoryAxisPosition$,
      fontSizePx: fontSizePx$
    }).pipe(
      takeUntil(destroy$),
      debounceTime(0),
      map(data => axisRequiredPadding({
        position: data.categoryAxisPosition,
        texts: data.categoryLabelData.map(d => d.textArr.join('\n')),
        fontSizePx: data.fontSizePx,
        rotate: data.baseCategoryAxisParams.tickTextRotate,
        tickPadding: data.baseCategoryAxisParams.tickPadding
      }))
    )

    // 軸標題位於軸線末端，與繪圖區的相對位置不隨繪圖區大小改變，
    // 因此以實際繪製結果量測超出繪圖區的距離，不會與自動留白互相觸發
    const labelRequiredPadding$ = labelOverflowPaddingObservable({
      rendered$: labelRendered$,
      layout$,
      label$: baseCategoryAxisParams$.pipe(map(params => params.title)),
      getSvgG: () => selection.node(),
      getLabelNodes: () => selection.selectAll<SVGTextElement, unknown>(`g.${categoryLabelClassName} text`).nodes()
    })

    // 刻度文字往軸兩端的溢出（例如旋轉的標籤、端點的長標籤）：等 transition 結束後以實際繪製結果量測
    const tickOverflowPadding$ = labelOverflowPaddingObservable({
      rendered$: labelRendered$,
      layout$,
      getSvgG: () => selection.node(),
      getLabelNodes: () => selection.selectAll<SVGTextElement, unknown>(`g.${xAxisClassName} .tick text`).nodes(),
      settleTime$: styles$.pipe(map(s => s.viewportTransitionDuration))
    })

    combineRequiredPaddingObservable([tickRequiredPadding$, labelRequiredPadding$, tickOverflowPadding$]).pipe(
      takeUntil(destroy$)
    ).subscribe(padding => onRequiredPaddingChange(padding))
  }

  combineLatest({
    axisSelection: axisSelection$,
    baseCategoryAxisParams: baseCategoryAxisParams$,
    tickTextAlign: tickTextAlign$,
    axisLabelAlign: axisLabelAlign$,
    gridAxesSize: gridAxesSize$,
    categoryAxis: categoryAxis$,
    categoryAxisPosition: effectiveCategoryAxisPosition$,
    valueAxisPosition: effectiveValueAxisPosition$,
    theme: theme$,
    styles: styles$,
    categoryScale: categoryScale$,
    categoryScaleDomain: categoryScaleDomain$,
    categoryLabelData: categoryLabelData$,
    textReverseTransform: textReverseTransform$,
    fontSizePx: fontSizePx$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async (d) => d),
  ).subscribe(data => {

    renderAxis({
      directPan: directPanUpdates.has(data.categoryAxis.scaleDomain),
      viewportDuration: data.styles.viewportTransitionDuration,
      selection: data.axisSelection,
      xAxisClassName,
      baseCategoryAxisParams: data.baseCategoryAxisParams,
      tickTextAlign: data.tickTextAlign,
      gridAxesSize: data.gridAxesSize,
      categoryAxisPosition: data.categoryAxisPosition,
      theme: data.theme,
      categoryScale: data.categoryScale,
      categoryScaleDomain: data.categoryScaleDomain,
      categoryLabelData: data.categoryLabelData,
      textReverseTransform: data.textReverseTransform,
      fontSizePx: data.fontSizePx
    })

    if (onTickLabelLayoutChange) {
      const { textX, textY } = calcTickTextPosition(data.baseCategoryAxisParams, data.categoryAxisPosition, data.gridAxesSize.height)
      const axisNode = data.axisSelection.select<SVGGElement>(`g.${xAxisClassName}`).node()
      onTickLabelLayoutChange({
        fontFamily: axisNode ? getComputedStyle(axisNode).fontFamily : '',
        rotate: data.baseCategoryAxisParams.tickTextRotate,
        textAnchor: data.tickTextAlign.textAnchor,
        dominantBaseline: data.tickTextAlign.dominantBaseline,
        textX,
        textY
      })
    }

    renderAxisLabel({
      selection: data.axisSelection,
      categoryLabelClassName,
      baseCategoryAxisParams: data.baseCategoryAxisParams,
      axisLabelAlign: data.axisLabelAlign,
      gridAxesSize: data.gridAxesSize,
      categoryAxisPosition: data.categoryAxisPosition,
      valueAxisPosition: data.valueAxisPosition,
      categoryAxisLabel: data.baseCategoryAxisParams.title,
      theme: data.theme,
      styles: data.styles,
      textReverseTransform: data.textReverseTransform,
    })

    labelRendered$.next()
  })

  return () => {
    destroy$.next(undefined)
  }
})