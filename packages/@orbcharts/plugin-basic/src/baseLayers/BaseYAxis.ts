import * as d3 from 'd3'
import {
  combineLatest,
  map,
  switchMap,
  debounceTime,
  takeUntil,
  shareReplay,
  distinctUntilChanged,
  Observable,
  Subject,
  of } from 'rxjs'
import type { BaseLayerFn } from '../types/BaseLayer'
import type { Layout, GraphicStyles, ContainerPositionScaled, XYAxis, Padding } from '../types/PluginParams'
import type { ComputedData, ComputedDatumMultivariate } from '../types/ComputedData'
import type { BaseYAxisParams } from './types'
import { createClassName, getColor, getColorScheme } from '../utils/orbchartsUtils'
import { measureTextWidth } from '../utils/commonUtils'
import { ColorType, Theme } from '@orbcharts/core'
import { ContainerSize, Placement } from '../types'
import { multivariateContainerSelectionsObservable } from '../utils/multivariateObservables'
import { parseTickFormatValue } from '../utils/d3Utils'
import { fontSizePxObservable } from '../utils/observables'
import { resolveValueTickValues, resolveDeprecatedNull } from '../utils/autoTicks'
import { axisRequiredPadding, labelOverflowPaddingObservable, combineRequiredPaddingObservable } from '../utils/requiredPadding'

interface BaseYAxisContext {
  selection: d3.Selection<any, unknown, any, unknown>
  pluginName: string
  layerName: string
  computedData$: Observable<ComputedData<'multivariate'>>
  // filteredMinMaxValue$: Observable<[number, number]>
  layerParams$: Observable<BaseYAxisParams>
  yAxis$: Observable<XYAxis>
  viewportDuration$: Observable<number>
  theme$: Observable<Theme>
  isSeriesSeprate$: Observable<boolean>
  containerPosition$: Observable<ContainerPositionScaled[]>
  containerSize$: Observable<ContainerSize>
  // layout$: Observable<Layout>
  // filteredXYMinMaxData$: Observable<{
  //   datumList: ComputedXYDatumMultivariate[];
  //   minXDatum: ComputedXYDatumMultivariate | null;
  //   maxXDatum: ComputedXYDatumMultivariate | null;
  //   minYDatum: ComputedXYDatumMultivariate | null;
  //   maxYDatum: ComputedXYDatumMultivariate | null;
  // }>
  yScale$: Observable<d3.ScaleLinear<number, number>>
  // xyMinMax$: Observable<{
  //   minX: number;
  //   maxX: number;
  //   minY: number;
  //   maxY: number;
  // }>
  // Optional: 回報此軸（刻度與軸標題）需要的留白，供 plugin 自動調整 layout
  onRequiredPaddingChange?: (padding: Padding) => void
  // Optional: 繪圖區 layout（selection 的原點即繪圖區左上角），用於量測軸標題超出繪圖區的距離
  layout$?: Observable<Layout>
}

const defaultTickSize = 6

const yTickTextAnchor = 'end'
const yTickDominantBaseline = 'middle'
const yAxisLabelAnchor = 'end'
const yAxisLabelDominantBaseline = 'auto'

function renderYAxisLabel ({ selection, yLabelClassName, layerParams, yAxis, theme }: {
  selection: d3.Selection<SVGGElement, any, any, any>,
  yLabelClassName: string
  layerParams: BaseYAxisParams
  yAxis: XYAxis
  theme: Theme
  // axisLabelAlign: TextAlign
  // textReverseTransform: string,
}) {
  const offsetX = layerParams.tickPadding - layerParams.titleOffset[0]
  const offsetY = layerParams.tickPadding + layerParams.titleOffset[1]
  let labelX = - offsetX
  let labelY = - offsetY

  const axisLabelSelection = selection
    .selectAll<SVGGElement, BaseYAxisParams>(`g.${yLabelClassName}`)
    .data([layerParams])
    .join('g')
    .classed(yLabelClassName, true)
    .each((d, i, g) => {
      const text = d3.select(g[i])
        .selectAll<SVGTextElement, BaseYAxisParams>(`text`)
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
        .attr('text-anchor', yAxisLabelAnchor)
        .attr('dominant-baseline', yAxisLabelDominantBaseline)
        .attr('font-size', theme.fontSize)
        .style('fill', getColor(layerParams.titleColorType, theme))
        // .style('transform', textReverseTransform)
        // 偏移使用 x, y 而非 transform 才不會受到外層 scale 變形影響
        .attr('x', labelX)
        .attr('y', labelY)
        .text(d => layerParams.title)
    })
    // .attr('transform', d => `translate(0, ${layout.height})`)
}

function renderYAxis ({ viewportDuration, selection, yAxisClassName, layerParams, containerSize, theme, yScale, tickValues }: {
  viewportDuration: number
  tickValues: number[]
  selection: d3.Selection<SVGGElement, any, any, any>,
  yAxisClassName: string
  layerParams: BaseYAxisParams
  // tickTextAlign: TextAlign
  containerSize: ContainerSize
  theme: Theme,
  yScale: d3.ScaleLinear<number, number>
  // textReverseTransform: string,
  // xyMinMax: {
  //   minX: number;
  //   maxX: number;
  //   minY: number;
  //   maxY: number;
  // }
}) {

  const yAxisSelection = selection
    .selectAll<SVGGElement, BaseYAxisParams>(`g.${yAxisClassName}`)
    .data([layerParams])
    .join('g')
    .classed(yAxisClassName, true)

  // const _yScale = d3.scaleLinear()
  //   .domain([0, 150])
  //   .range([416.5, 791.349])

  // 刻度文字偏移
  let tickPadding = layerParams.tickPadding

  // 設定Y軸刻度
  const yAxis = d3.axisLeft(yScale)
    .scale(yScale)
    .tickValues(tickValues) // 刻度（'auto' 時已依空間減少數量）
    .tickFormat(d => parseTickFormatValue(d, layerParams.tickFormat))
    .tickSize(layerParams.tickFullLine == true
      ? -containerSize.width
      : defaultTickSize)
    .tickPadding(tickPadding)
  
  const yAxisEl = yAxisSelection
    .transition()
    .duration(viewportDuration)
    .ease(d3.easeLinear) // 線性的 - 當托曳或快速變動的時候比較滑順
    .call(yAxis)
  
  yAxisEl.selectAll('line')
    .style('fill', 'none')
    .style('stroke', layerParams.tickLineVisible == true ? getColor(layerParams.tickColorType, theme) : 'none')
    .style('stroke-dasharray', layerParams.tickLineDashArray)
    .attr('pointer-events', 'none')
  
  yAxisEl.selectAll('path')
    .style('fill', 'none')
    // .style('stroke', this.layerParams.axisLineColor!)
    .style('stroke', layerParams.axisLineVisible == true ? getColor(layerParams.axisLineColorType, theme) : 'none')
    .style('shape-rendering', 'crispEdges')
  
  // const yText = yAxisEl.selectAll('text')
  const yText = yAxisSelection.selectAll('text')
    // .style('font-family', 'sans-serif')
    .attr('font-size', theme.fontSize)
    .style('color', getColor(layerParams.tickTextColorType, theme))
    .attr('text-anchor', yTickTextAnchor)
    .attr('dominant-baseline', yTickDominantBaseline)
    // .attr('dy', 0)
    .attr('x', - tickPadding)
    .attr('dy', 0)
  // yText.style('transform', textReverseTransform)
  
  // // 抵消掉預設的偏移
  // if (fullDataFormatter.grid.valueAxis.position === 'bottom' || fullDataFormatter.grid.valueAxis.position === 'top') {
  //   yText.attr('dy', 0)
  // }

  return yAxisSelection
}


export const createBaseYAxis: BaseLayerFn<BaseYAxisContext> = ({
  selection,
  pluginName,
  layerName,
  computedData$,
  layerParams$,
  yAxis$,
  viewportDuration$,
  theme$,
  isSeriesSeprate$,
  containerPosition$,
  containerSize$,
  // layout$,
  // filteredXYMinMaxData$,
  yScale$,
  onRequiredPaddingChange,
  layout$,
  // xyMinMax$
}) => {

  const destroy$ = new Subject()

  // 實際顯示的刻度值：ticks 為 'auto' 時依軸長減少數量，避免刻度文字重疊
  const tickValues$: Observable<number[]> = combineLatest({
    scale: yScale$,
    layerParams: layerParams$,
    containerSize: containerSize$,
    fontSizePx: fontSizePxObservable(theme$)
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0),
    map(data => resolveValueTickValues({
      domain: data.scale.domain(),
      ticks: resolveDeprecatedNull(data.layerParams.ticks, `${pluginName}.${layerName}`, 'ticks'),
      axisLength: data.containerSize.height,
      format: d => String(parseTickFormatValue(d, data.layerParams.tickFormat)),
      fontSizePx: data.fontSizePx,
      rotate: 0,
      isVerticalAxis: true
    })),
    shareReplay(1)
  )

  // 軸標題繪製完成通知（用於量測軸標題佔用的空間）
  const labelRendered$ = new Subject<void>()

  // const containerClassName = createClassName(pluginName, 'container')
  const yAxisGClassName = createClassName(pluginName, layerName, 'yAxisG')
  const yAxisClassName = createClassName(pluginName, layerName, 'yAxis')
  const yLabelClassName = createClassName(pluginName, layerName, 'yLabel')

  const containerSelection$ = multivariateContainerSelectionsObservable({
    selection,
    pluginName,
    layerName,
    clipPathID: null,
    computedData$,
    containerPosition$,
    isSeriesSeprate$,
  }).pipe(
    takeUntil(destroy$),
  )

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
  //   switchMap(async (d) => d),
  //   map(data => {
  //     return data.isSeriesSeprate
  //       // category分開的時候顯示各別axis
  //       ? data.computedData
  //       // category合併的時候只顯示第一個axis
  //       : [data.computedData[0]]
  //   }),
  //   map((computedData, i) => {
  //     return selection
  //       .selectAll<SVGGElement, ComputedDatumMultivariate[]>(`g.${containerClassName}`)
  //       .data(computedData, d => d[0] ? d[0].categoryIndex : i)
  //       .join('g')
  //       .classed(containerClassName, true)
  //   })
  // )

  const axisSelection$ = containerSelection$.pipe(
    takeUntil(destroy$),
    map((containerSelection, i) => {
      return containerSelection
        .selectAll<SVGGElement, ComputedDatumMultivariate[]>(`g.${yAxisGClassName}`)
        .data([yAxisGClassName])
        .join('g')
        .classed(yAxisGClassName, true)
    })
  )

  // combineLatest({
  //   containerSelection: containerSelection$,
  //   gridContainerPosition: containerPosition$
  // }).pipe(
  //   takeUntil(destroy$),
  //   switchMap(async d => d)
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

  // const textReverseTransform$ = containerPosition$.pipe(
  //   takeUntil(destroy$),
  //   switchMap(async (d) => d),
  //   map(containerPosition => {
  //     // const axesRotateXYReverseValue = `rotateX(${data.gridAxesReverseTransform.rotateX}deg) rotateY(${data.gridAxesReverseTransform.rotateY}deg)`
  //     // const axesRotateReverseValue = `rotate(${data.gridAxesReverseTransform.rotate}deg)`
  //     const containerScaleReverseValue = `scale(${1 / containerPosition[0].scale[0]}, ${1 / containerPosition[0].scale[1]})`
  //     // 抵消最外層scale
  //     return `${containerScaleReverseValue}`
  //   }),
  //   distinctUntilChanged()
  // )

  // const yScale$: Observable<d3.ScaleLinear<number, number>> = new Observable(subscriber => {
  //   combineLatest({
  //     fullDataFormatter: fullDataFormatter$,
  //     layout: layout$,
  //     // xyMinMax: observer.xyMinMax$
  //     filteredXYMinMaxData: filteredXYMinMaxData$
  //   }).pipe(
  //     takeUntil(destroy$),
  //     switchMap(async (d) => d),
  //   ).subscribe(data => {
  //     const valueIndex = data.fullDataFormatter.xAxis.valueIndex
  //     if (!data.filteredXYMinMaxData.minYDatum || !data.filteredXYMinMaxData.maxYDatum
  //       || data.filteredXYMinMaxData.minYDatum.value[valueIndex] == null || data.filteredXYMinMaxData.maxYDatum.value[valueIndex] == null
  //     ) {
  //       return
  //     }
  //     let maxValue = data.filteredXYMinMaxData.maxYDatum.value[valueIndex]
  //     let minValue = data.filteredXYMinMaxData.minYDatum.value[valueIndex]
  //     if (maxValue === minValue && maxValue === 0) {
  //       // 避免最大及最小值同等於 0 造成無法計算scale
  //       maxValue = 1
  //     }

  //     const yScale: d3.ScaleLinear<number, number> = createValueToAxisScale({
  //       maxValue,
  //       minValue,
  //       axisWidth: data.layout.height,
  //       scaleDomain: data.fullDataFormatter.yAxis.scaleDomain,
  //       scaleRange: data.fullDataFormatter.yAxis.scaleRange,
  //       reverse: true
  //     })

  //     subscriber.next(yScale)
  //   })
  // })


  combineLatest({
    viewportDuration: viewportDuration$,
    axisSelection: axisSelection$,
    layerParams: layerParams$,
    // tickTextAlign: tickTextAlign$,
    // axisLabelAlign: axisLabelAlign$,
    computedData: computedData$,
    containerSize: containerSize$,
    yAxis: yAxis$,
    yScale: yScale$,
    tickValues: tickValues$,
    theme: theme$
    // textReverseTransform: textReverseTransform$,
    // xyMinMax: xyMinMax$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async (d) => d),
  ).subscribe(data => {

    renderYAxis({
      viewportDuration: data.viewportDuration,
      selection: data.axisSelection,
      yAxisClassName,
      layerParams: data.layerParams,
      // tickTextAlign: data.tickTextAlign,
      containerSize: data.containerSize,
      theme: data.theme,
      yScale: data.yScale,
      tickValues: data.tickValues,
      // textReverseTransform: data.textReverseTransform,
      // xyMinMax: data.xyMinMax
    })

    renderYAxisLabel({
      selection: data.axisSelection,
      yLabelClassName,
      layerParams: data.layerParams,
      // axisLabelAlign: data.axisLabelAlign,
      yAxis: data.yAxis,
      theme: data.theme,
      // textReverseTransform: data.textReverseTransform,
    })

    labelRendered$.next()

  })

  // 計算此軸需要的留白：刻度數量取決於軸長，但軸的厚度是另一個方向，不會互相觸發；
  // 軸標題以實際繪製結果量測。兩者皆不隨 layout 改變，不會與自動留白互相觸發
  if (onRequiredPaddingChange) {
    const tickRequiredPadding$ = combineLatest({
      tickValues: tickValues$,
      layerParams: layerParams$,
      position: of('left' as const),
      fontSizePx: fontSizePxObservable(theme$)
    }).pipe(
      debounceTime(0),
      map(data => axisRequiredPadding({
        position: 'left',
        texts: data.tickValues
          .map(d => String(parseTickFormatValue(d, data.layerParams.tickFormat))),
        fontSizePx: data.fontSizePx,
        rotate: 0,
        tickPadding: data.layerParams.tickPadding
      }))
    )

    const labelRequiredPadding$ = labelOverflowPaddingObservable({
      rendered$: labelRendered$,
      layout$,
      label$: layerParams$.pipe(map(params => params.title)),
      getSvgG: () => selection.node(),
      getLabelNodes: () => selection.selectAll<SVGTextElement, unknown>(`g.${yLabelClassName} text`).nodes()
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

  return () => {
    destroy$.next(undefined)
  }
}