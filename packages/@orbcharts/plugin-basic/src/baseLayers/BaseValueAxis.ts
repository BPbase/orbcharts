import type { NumberFormat } from '../types/PluginParams'
import * as d3 from 'd3'
import {
  combineLatest,
  debounceTime,
  switchMap,
  distinctUntilChanged,
  first,
  map,
  takeUntil,
  shareReplay,
  Observable,
  Subject } from 'rxjs'
import type { ColorType, Theme } from '@orbcharts/core'
import type { BaseLayerFn } from '../types/BaseLayer'
import type {
  CategoryAxis,
  ValueAxis,
  ComputedDatumGrid,
  ContainerPositionScaled,
  ContainerSize,
  TransformData,
  ComputedData,
  GraphicStyles,
  AxisPosition,
  Padding,
  Layout
} from '../types'
import { createValueToAxisScale } from '../utils/d3Scale'
import { parseTickFormatValue, getTickTextTransform } from '../utils/d3Utils'
import { getColor, getMinMaxValue, createClassName } from '../utils/orbchartsUtils'
import { gridContainerSelectionsObservable } from '../utils/gridObservables'
import { fontSizePxObservable } from '../utils/observables'
import { resolveValueTickValues, resolveDeprecatedNull } from '../utils/autoTicks'
import { axisRequiredPadding, labelOverflowPaddingObservable, combineRequiredPaddingObservable } from '../utils/requiredPadding'

export interface BaseValueAxisParams {
    title: string;
    titleOffset: [number, number];
    titleColorType: ColorType;
    axisLineVisible: boolean;
    axisLineColorType: ColorType;
    /** 刻度數量；'auto' 為依空間自動決定（避免文字重疊）。null 已不建議使用（視同 'auto'） */
    ticks: number | 'auto' | null;
    tickFormat: NumberFormat;
    tickLineVisible: boolean;
    tickPadding: number;
    tickFullLine: boolean;
    tickLineDashArray: string;
    tickColorType: ColorType;
    tickTextRotate: number;
    tickTextColorType: ColorType;
}

interface BaseValueAxisContext {
  selection: d3.Selection<any, unknown, any, unknown>
  pluginName: string
  layerName: string
  computedData$: Observable<ComputedData<'grid'>>
  filteredMinMaxValue$: Observable<[number, number]>
  baseValueAxisParams$: Observable<BaseValueAxisParams>
  categoryAxis$: Observable<CategoryAxis>
  valueAxis$: Observable<ValueAxis>
  viewportDuration$: Observable<number>
  theme$: Observable<Theme>
  gridAxesTransform$: Observable<TransformData>
  gridAxesReverseTransform$: Observable<TransformData>
  // gridAxesSize$: Observable<{
  //   width: number;
  //   height: number;
  // }>
  gridContainerPosition$: Observable<ContainerPositionScaled[]>
  gridAxesSize$: Observable<ContainerSize>
  // gridAxesContainerSize$: Observable<ContainerSize>
  isSeriesSeprate$: Observable<boolean>
  // Optional: when provided, overrides reading position from axis objects
  categoryAxisPosition$?: Observable<AxisPosition>
  valueAxisPosition$?: Observable<AxisPosition>
  // Optional: 回報此軸（刻度與軸標題）需要的留白，供 plugin 自動調整 layout
  onRequiredPaddingChange?: (padding: Padding) => void
  // Optional: 繪圖區 layout（selection 的原點即繪圖區左上角），用於量測軸標題超出繪圖區的距離
  layout$?: Observable<Layout>
}

interface TextAlign {
  textAnchor: "start" | "middle" | "end"
  dominantBaseline: "middle" | "auto" | "hanging"
}

// const pluginName = 'ValueAxis'
// const containerClassName = createClassName(pluginName, 'container')
// const yAxisGClassName = createClassName(pluginName, 'yAxisG')
// const yAxisClassName = createClassName(pluginName, 'yAxis')
// const textClassName = createClassName(pluginName, 'text')
const defaultTickSize = 6

function renderAxisLabel ({ selection, textClassName, baseValueAxisParams, axisLabelAlign, gridAxesSize, categoryAxisPosition, valueAxisPosition, valueAxisLabel, theme, textReverseTransform }: {
  selection: d3.Selection<SVGGElement, any, any, any>,
  textClassName: string
  baseValueAxisParams: BaseValueAxisParams
  axisLabelAlign: TextAlign
  gridAxesSize: ContainerSize
  categoryAxisPosition: AxisPosition
  valueAxisPosition: AxisPosition
  valueAxisLabel: string
  theme: Theme
  textReverseTransform: string,
}) {
  const offsetX = baseValueAxisParams.tickPadding - baseValueAxisParams.titleOffset[0]
  const offsetY = baseValueAxisParams.tickPadding + baseValueAxisParams.titleOffset[1]
  let labelX = 0
  let labelY = 0
  if (categoryAxisPosition === 'bottom') {
    // labelY = - gridAxesSize.height - offsetY
    labelY = - offsetY
    if (valueAxisPosition === 'left') {
      labelX = - offsetX
    } else if (valueAxisPosition === 'right') {
      labelX = offsetX
    }
  } else if (categoryAxisPosition === 'top') {
    // labelY = gridAxesSize.height + offsetY
    labelY = offsetY
    if (valueAxisPosition === 'left') {
      labelX = - offsetX
    } else if (valueAxisPosition === 'right') {
      labelX = offsetX
    }
  } else if (categoryAxisPosition === 'left') {
    // labelX = gridAxesSize.width + offsetX
    labelX = offsetX
    if (valueAxisPosition === 'bottom') {
      labelY = offsetY
    } else if (valueAxisPosition === 'top') {
      labelY = - offsetY
    }
  } else if (categoryAxisPosition === 'right') {
    labelX = - offsetX
    if (valueAxisPosition === 'bottom') {
      labelY = offsetY
    } else if (valueAxisPosition === 'top') {
      labelY = - offsetY
    }
  }

  const axisLabelSelection = selection
    .selectAll<SVGGElement, BaseValueAxisParams>(`g.${textClassName}`)
    .data([baseValueAxisParams])
    .join('g')
    .classed(textClassName, true)
    .each((d, i, g) => {
      const text = d3.select(g[i])
        .selectAll<SVGTextElement, BaseValueAxisParams>(`text`)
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
        .style('fill', getColor(baseValueAxisParams.titleColorType, theme))
        .style('transform', textReverseTransform)
        // 偏移使用 x, y 而非 transform 才不會受到外層 scale 變形影響
        .attr('x', labelX)
        .attr('y', labelY)
        .text(d => valueAxisLabel)
    })
    .attr('transform', d => `translate(0, ${gridAxesSize.height})`)
    // .attr('transform', d => `translate(${- baseValueAxisParams.tickPadding + baseValueAxisParams.titleOffset[0]}, ${gridAxesSize.height + baseValueAxisParams.tickPadding + baseValueAxisParams.titleOffset[1]})`)


}

function renderAxis ({ viewportDuration, selection, yAxisClassName, baseValueAxisParams, tickTextAlign, gridAxesSize, valueAxisPosition, valueScale, tickValues, textReverseTransform, theme }: {
  viewportDuration: number
  tickValues: number[]
  selection: d3.Selection<SVGGElement, any, any, any>,
  yAxisClassName: string
  baseValueAxisParams: BaseValueAxisParams
  tickTextAlign: TextAlign
  gridAxesSize: ContainerSize
  valueAxisPosition: AxisPosition
  valueScale: d3.ScaleLinear<number, number>
  textReverseTransform: string,
  theme: Theme
}) {

  const yAxisSelection = selection
    .selectAll<SVGGElement, BaseValueAxisParams>(`g.${yAxisClassName}`)
    .data([baseValueAxisParams])
    .join('g')
    .classed(yAxisClassName, true)

  // const _valueScale = d3.scaleLinear()
  //   .domain([0, 150])
  //   .range([416.5, 791.349])

  // 刻度文字偏移
  let tickPadding = 0
  let textY = 0
  if (valueAxisPosition === 'left') {
    tickPadding = baseValueAxisParams.tickPadding
    textY = 0
  } else if (valueAxisPosition === 'right') {
    tickPadding = - baseValueAxisParams.tickPadding
    textY = 0
  } else if (valueAxisPosition === 'bottom') {
    tickPadding = 0
    textY = baseValueAxisParams.tickPadding
  } else if (valueAxisPosition === 'top') {
    tickPadding = 0
    textY = - baseValueAxisParams.tickPadding
  }

  const tickSize = baseValueAxisParams.tickFullLine == true
    ? -gridAxesSize.width
    : defaultTickSize

  // 設定Y軸刻度
  const yAxis = d3.axisLeft(valueScale)
    .scale(valueScale)
    .tickValues(tickValues) // 刻度（'auto' 時已依空間減少數量）
    .tickFormat(d => parseTickFormatValue(d, baseValueAxisParams.tickFormat))
    .tickSize(tickSize)
    .tickPadding(tickPadding)
  
  const yAxisEl = yAxisSelection
    .transition()
    .duration(viewportDuration)
    .ease(d3.easeLinear) // 線性的 - 當托曳或快速變動的時候比較滑順
    .call(yAxis)
  
  yAxisEl.selectAll('line')
    .style('fill', 'none')
    .style('stroke', baseValueAxisParams.tickLineVisible == true ? getColor(baseValueAxisParams.tickColorType, theme) : 'none')
    .style('stroke-dasharray', baseValueAxisParams.tickLineDashArray)
    .style('vector-effect', 'non-scaling-stroke') // 避免 scale 導致線條變形
    .attr('pointer-events', 'none')
  
  yAxisEl.selectAll('path')
    .style('fill', 'none')
    // .style('stroke', this.baseValueAxisParams.axisLineColor!)
    .style('stroke', baseValueAxisParams.axisLineVisible == true ? getColor(baseValueAxisParams.axisLineColorType, theme) : 'none')
    .style('shape-rendering', 'crispEdges')
  
  // const yText = yAxisEl.selectAll('text')
  const yText = yAxisSelection.selectAll('text')
    // .style('font-family', 'sans-serif')
    .attr('font-size', theme.fontSize)
    .style('color', getColor(baseValueAxisParams.tickTextColorType, theme))
    .attr('text-anchor', tickTextAlign.textAnchor)
    .attr('dominant-baseline', tickTextAlign.dominantBaseline)
    // .attr('dy', 0)
    .attr('y', textY)
    .attr('dy', 0)
  // 以文字錨點為中心旋轉：d3.axisLeft 的文字位於 x = -(max(tickSize, 0) + tickPadding)
  yText.style('transform', getTickTextTransform(
    textReverseTransform,
    baseValueAxisParams.tickTextRotate,
    -(Math.max(tickSize, 0) + tickPadding),
    textY
  ))
  
  // 抵消掉預設的偏移
  if (valueAxisPosition === 'bottom' || valueAxisPosition === 'top') {
    yText.attr('dy', 0)
  }

  return yAxisSelection
}



export const createBaseValueAxis: BaseLayerFn<BaseValueAxisContext> = ({
  selection,
  pluginName,
  layerName,
  computedData$,
  filteredMinMaxValue$,
  baseValueAxisParams$,
  categoryAxis$,
  valueAxis$,
  viewportDuration$,
  theme$,
  gridAxesSize$,
  gridAxesTransform$,
  gridAxesReverseTransform$,
  // gridAxesSize$,
  gridContainerPosition$,
  // gridAxesContainerSize$,
  isSeriesSeprate$,
  categoryAxisPosition$: _categoryAxisPosition$,
  valueAxisPosition$: _valueAxisPosition$,
  onRequiredPaddingChange,
  layout$,
}) => {
  
  const destroy$ = new Subject()

  // Derive effective axis positions: use provided observables if available,
  // otherwise fall back to reading from axis objects (backward compat)
  const effectiveCategoryAxisPosition$: Observable<AxisPosition> = _categoryAxisPosition$
    ?? categoryAxis$.pipe(map(ca => ((ca as any).position ?? 'bottom') as AxisPosition))

  const effectiveValueAxisPosition$: Observable<AxisPosition> = _valueAxisPosition$
    ?? valueAxis$.pipe(map(va => ((va as any).position ?? 'left') as AxisPosition))

  const containerClassName = createClassName(pluginName, layerName, 'container')
  const yAxisGClassName = createClassName(pluginName, layerName, 'yAxisG')
  const yAxisClassName = createClassName(pluginName, layerName, 'yAxis')
  const textClassName = createClassName(pluginName, layerName, 'text')

  const containerSelection$ = gridContainerSelectionsObservable({
    selection,
    pluginName,
    layerName,
    computedData$,
    gridContainerPosition$,
    isSeriesSeprate$
  })

  // const containerSelection$ = combineLatest({
  //   computedData: computedData$.pipe(
  //     distinctUntilChanged((a, b) => {
  //       // 只有當series的數量改變時，才重新計算
  //       return a.length === b.length
  //     }),
  //   ),
  //   isSeriesSeprate: isSeriesSeprate$
  // }).pipe(
  //   takeUntil(destroy$),
  //   debounceTime(0),
  //   map(data => {
  //     return data.isSeriesSeprate
  //       // series分開的時候顯示各別axis
  //       ? data.computedData
  //       // series合併的時候只顯示第一個axis
  //       : [data.computedData[0]]
  //   }),
  //   map((computedData, i) => {
  //     return selection
  //       .selectAll<SVGGElement, ComputedDatumGrid[]>(`g.${containerClassName}`)
  //       .data(computedData, d => d[0] ? d[0].seriesIndex : i)
  //       .join('g')
  //       .classed(containerClassName, true)
  //   })
  // )

  const axisSelection$ = containerSelection$.pipe(
    takeUntil(destroy$),
    map((containerSelection, i) => {
      return containerSelection
        .selectAll<SVGGElement, ComputedDatumGrid[]>(`g.${yAxisGClassName}`)
        .data([yAxisGClassName])
        .join('g')
        .classed(yAxisGClassName, true)
    })
  )

  // combineLatest({
  //   containerSelection: containerSelection$,
  //   gridContainerPosition: gridContainerPosition$
  // }).pipe(
  //   takeUntil(destroy$),
  //   debounceTime(0)
  // ).subscribe(data => {
  //   data.containerSelection
  //     .attr('transform', (d, i) => {
  //       const gridContainerPosition = data.gridContainerPosition[i] ?? data.gridContainerPosition[0]
  //       const translate = gridContainerPosition.translate
  //       const scale = gridContainerPosition.scale
  //       // return `translate(${translate[0]}, ${translate[1]}) scale(${scale[0]}, ${scale[1]})`
  //       return `translate(${translate[0]}, ${translate[1]})`
  //     })
  //     // .attr('opacity', 0)
  //     // .transition()
  //     // .attr('opacity', 1)
  // })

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

  // const textReverseTransform$: Observable<string> = new Observable(subscriber => {
  //   combineLatest({
  //     baseValueAxisParams: baseValueAxisParams$,
  //     layout: layout$
  //   }).pipe(
  //     takeUntil(destroy$),
  //     // 轉換後會退訂前一個未完成的訂閱事件，因此可以取到「同時間」最後一次的訂閱事件
  //     debounceTime(0),
  //   ).subscribe(data => {

  //     const transformData = Object.assign({}, data.layout.content.axesTransformData)

  //     const value = getAxesTransformValue({
  //       translate: [0, 0],
  //       scale: [transformData.scale[0] * -1, transformData.scale[1] * -1],
  //       rotate: transformData.rotate * -1 + data.baseValueAxisParams.tickTextRotate,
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
    debounceTime(0),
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

  // const minMax$: Observable<[number, number]> = new Observable(subscriber => {
  //   combineLatest({
  //     fullDataFormatter: fullDataFormatter$,
  //     computedData: computedData$
  //   }).pipe(
  //     takeUntil(destroy$),
  //     debounceTime(0),
  //   ).subscribe(data => {
  //     const groupMin = 0
  //     const groupMax = data.computedData[0] ? data.computedData[0].length - 1 : 0
  //     // const groupScaleDomainMin = data.fullDataFormatter.categoryAxis.scaleDomain[0] === 'auto'
  //     //   ? groupMin - data.fullDataFormatter.categoryAxis.scalePadding
  //     //   : data.fullDataFormatter.categoryAxis.scaleDomain[0] as number - data.fullDataFormatter.categoryAxis.scalePadding
  //     const groupScaleDomainMin = data.fullDataFormatter.categoryAxis.scaleDomain[0] - data.fullDataFormatter.categoryAxis.scalePadding
  //     const groupScaleDomainMax = data.fullDataFormatter.categoryAxis.scaleDomain[1] === 'max'
  //       ? groupMax + data.fullDataFormatter.categoryAxis.scalePadding
  //       : data.fullDataFormatter.categoryAxis.scaleDomain[1] as number + data.fullDataFormatter.categoryAxis.scalePadding
        
  //     const filteredData = data.computedData.map((d, i) => {
  //       return d.filter((_d, _i) => {
  //         return _i >= groupScaleDomainMin && _i <= groupScaleDomainMax
  //       })
  //     })
    
  //     const filteredMinMax = getMinMaxValue(filteredData.flat())
  //     if (filteredMinMax[0] === filteredMinMax[1]) {
  //       filteredMinMax[0] = filteredMinMax[1] - 1 // 避免最大及最小值相同造成無法計算scale
  //     }
  //     subscriber.next(filteredMinMax)
  //   })
  // })

  const valueScale$: Observable<d3.ScaleLinear<number, number>> = new Observable(subscriber => {
    combineLatest({
      valueAxis: valueAxis$,
      gridAxesSize: gridAxesSize$,
      // minMax: minMax$
      filteredMinMaxValue: filteredMinMaxValue$
    }).pipe(
      takeUntil(destroy$),
      debounceTime(0),
    ).subscribe(data => {
      let maxValue = data.filteredMinMaxValue[1]
      let minValue = data.filteredMinMaxValue[0]
      if (maxValue === minValue && maxValue === 0) {
        // 避免最大及最小值同等於 0 造成無法計算scale
        maxValue = 1
      }
    
      const valueScale: d3.ScaleLinear<number, number> = createValueToAxisScale({
        maxValue,
        minValue,
        axisWidth: data.gridAxesSize.height,
        scaleDomain: data.valueAxis.scaleDomain,
        scaleRange: data.valueAxis.scaleRange
      })

      subscriber.next(valueScale)
    })
  })

  const fontSizePx$ = fontSizePxObservable(theme$)

  // 實際顯示的刻度值：ticks 為 'auto' 時依軸長減少數量，避免刻度文字重疊
  const tickValues$: Observable<number[]> = combineLatest({
    valueScale: valueScale$,
    baseValueAxisParams: baseValueAxisParams$,
    valueAxisPosition: effectiveValueAxisPosition$,
    gridAxesSize: gridAxesSize$,
    fontSizePx: fontSizePx$,
    gridContainerPosition: gridContainerPosition$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0),
    map(data => {
      const isVerticalAxis = data.valueAxisPosition === 'left' || data.valueAxisPosition === 'right'
      // 多個 container（如 separateSeries）時整張圖依 container 縮小繪製，但刻度文字不縮放，
      // 因此以縮放後的實際軸長判斷刻度文字是否重疊
      const containerScale = data.gridContainerPosition[0]?.scale ?? [1, 1]
      return resolveValueTickValues({
        domain: data.valueScale.domain(),
        ticks: resolveDeprecatedNull(data.baseValueAxisParams.ticks, `${pluginName}.${layerName}`, 'ticks'),
        axisLength: data.gridAxesSize.height * (isVerticalAxis ? containerScale[1] : containerScale[0]),
        format: d => String(parseTickFormatValue(d, data.baseValueAxisParams.tickFormat)),
        fontSizePx: data.fontSizePx,
        rotate: data.baseValueAxisParams.tickTextRotate,
        isVerticalAxis
      })
    }),
    shareReplay(1)
  )

  // 軸標題繪製完成通知（用於量測軸標題佔用的空間）
  const labelRendered$ = new Subject<void>()

  // 計算刻度需要的留白（軸的厚度）：刻度值的數量取決於軸長，但厚度是另一個方向
  // （例如直立的軸：數量看高度、厚度是寬度），因此不會與自動留白互相觸發
  if (onRequiredPaddingChange) {
    const tickRequiredPadding$ = combineLatest({
      tickValues: tickValues$,
      baseValueAxisParams: baseValueAxisParams$,
      valueAxisPosition: effectiveValueAxisPosition$,
      fontSizePx: fontSizePx$
    }).pipe(
      takeUntil(destroy$),
      debounceTime(0),
      map(data => {
        const texts = data.tickValues
          .map(d => String(parseTickFormatValue(d, data.baseValueAxisParams.tickFormat)))
        return axisRequiredPadding({
          position: data.valueAxisPosition,
          texts,
          fontSizePx: data.fontSizePx,
          rotate: data.baseValueAxisParams.tickTextRotate,
          tickPadding: data.baseValueAxisParams.tickPadding
        })
      })
    )

    // 軸標題位於軸線末端，與繪圖區的相對位置不隨繪圖區大小改變，
    // 因此以實際繪製結果量測超出繪圖區的距離，不會與自動留白互相觸發
    const labelRequiredPadding$ = labelOverflowPaddingObservable({
      rendered$: labelRendered$,
      layout$,
      label$: baseValueAxisParams$.pipe(map(params => params.title)),
      getSvgG: () => selection.node(),
      getLabelNodes: () => selection.selectAll<SVGTextElement, unknown>(`g.${textClassName} text`).nodes()
    })

    // 刻度文字往軸兩端的溢出（例如旋轉的標籤、端點的長標籤）：等 transition 結束後以實際繪製結果量測
    const tickOverflowPadding$ = labelOverflowPaddingObservable({
      rendered$: labelRendered$,
      layout$,
      getSvgG: () => selection.node(),
      getLabelNodes: () => selection.selectAll<SVGTextElement, unknown>(`g.${yAxisClassName} .tick text`).nodes(),
      settleTime$: viewportDuration$
    })

    combineRequiredPaddingObservable([tickRequiredPadding$, labelRequiredPadding$, tickOverflowPadding$]).pipe(
      takeUntil(destroy$)
    ).subscribe(padding => onRequiredPaddingChange(padding))
  }

  const tickTextAlign$: Observable<TextAlign> = combineLatest({
    valueAxisPosition: effectiveValueAxisPosition$,
    baseValueAxisParams: baseValueAxisParams$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0),
    map(data => {
      let textAnchor: 'start' | 'middle' | 'end' = 'start'
      let dominantBaseline: 'auto' | 'middle' | 'hanging' = 'hanging'

      if (data.valueAxisPosition === 'left') {
        textAnchor = 'end'
        dominantBaseline = 'middle'
      } else if (data.valueAxisPosition === 'right') {
        textAnchor = 'start'
        dominantBaseline = 'middle'
      } else if (data.valueAxisPosition === 'bottom') {
        // 旋轉時以文字末端（逆時針）或開頭（順時針）對齊刻度，讓文字往軸外側延伸
        textAnchor = data.baseValueAxisParams.tickTextRotate < 0
          ? 'end'
          : data.baseValueAxisParams.tickTextRotate > 0
            ? 'start'
            : 'middle'
        dominantBaseline = 'hanging'
      } else if (data.valueAxisPosition === 'top') {
        textAnchor = data.baseValueAxisParams.tickTextRotate < 0
          ? 'start'
          : data.baseValueAxisParams.tickTextRotate > 0
            ? 'end'
            : 'middle'
        dominantBaseline = 'auto'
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
    map(d => {
      let textAnchor: 'start' | 'middle' | 'end' = 'start'
      let dominantBaseline: 'auto' | 'middle' | 'hanging' = 'hanging'

      if (d.categoryAxisPosition === 'bottom') {
        dominantBaseline = 'auto'
      } else if (d.categoryAxisPosition === 'top') {
        dominantBaseline = 'hanging'
      } else if (d.categoryAxisPosition === 'left') {
        textAnchor = 'start'
      } else if (d.categoryAxisPosition === 'right') {
        textAnchor = 'end'
      }
      if (d.valueAxisPosition === 'left') {
        textAnchor = 'end'
      } else if (d.valueAxisPosition === 'right') {
        textAnchor = 'start'
      } else if (d.valueAxisPosition === 'bottom') {
        dominantBaseline = 'hanging'
      } else if (d.valueAxisPosition === 'top') {
        dominantBaseline = 'auto'
      }
      return {
        textAnchor,
        dominantBaseline
      }
    })
  )
  

  combineLatest({
    viewportDuration: viewportDuration$,
    axisSelection: axisSelection$,
    baseValueAxisParams: baseValueAxisParams$,
    tickTextAlign: tickTextAlign$,
    axisLabelAlign: axisLabelAlign$,
    computedData: computedData$,
    gridAxesSize: gridAxesSize$,
    valueAxis: valueAxis$,
    categoryAxisPosition: effectiveCategoryAxisPosition$,
    valueAxisPosition: effectiveValueAxisPosition$,
    valueScale: valueScale$,
    tickValues: tickValues$,
    textReverseTransform: textReverseTransform$,
    theme: theme$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0),
  ).subscribe(data => {

    renderAxis({
      viewportDuration: data.viewportDuration,
      selection: data.axisSelection,
      yAxisClassName,
      baseValueAxisParams: data.baseValueAxisParams,
      tickTextAlign: data.tickTextAlign,
      gridAxesSize: data.gridAxesSize,
      valueAxisPosition: data.valueAxisPosition,
      valueScale: data.valueScale,
      tickValues: data.tickValues,
      textReverseTransform: data.textReverseTransform,
      theme: data.theme
    })

    renderAxisLabel({
      selection: data.axisSelection,
      textClassName,
      baseValueAxisParams: data.baseValueAxisParams,
      axisLabelAlign: data.axisLabelAlign,
      gridAxesSize: data.gridAxesSize,
      categoryAxisPosition: data.categoryAxisPosition,
      valueAxisPosition: data.valueAxisPosition,
      valueAxisLabel: data.baseValueAxisParams.title,
      theme: data.theme,
      textReverseTransform: data.textReverseTransform,
    })

    labelRendered$.next()
  })

  return () => {
    destroy$.next(undefined)
  }
}
