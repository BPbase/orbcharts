import * as d3 from 'd3'
import {
  iif,
  combineLatest,
  map,
  switchMap,
  takeUntil,
  distinctUntilChanged,
  Observable,
  Subject } from 'rxjs'
import type { BaseLayerFn } from '../types/BaseLayer'
import type {
  EventData,
} from '@orbcharts/core'
import type {
  ComputedDatumGrid,
  ComputedData,
  ContainerPositionScaled,
  Layout,
  TransformData, 
  GraphicStyles} from '../types'
import type { ComputedStackedLayoutDatumGrid, ComputedStackedAxesDataGrid, GridPlotPluginParams } from '../plugins/GridPlot/types'
import { getD3TransitionEase } from '../utils/d3Utils'
import { createClassName, createUniID } from '../utils/orbchartsUtils'
import { gridSelectionsObservable } from '../utils/gridObservables'
import { shareReplay } from 'rxjs/operators'
import { resolveDeprecatedZero } from '../utils/autoTicks'
import { calcAutoBarWidth, resolveBarPadding, AUTO_BAR_GROUP_PADDING_MAX } from '../utils/barLayout'

export interface BaseStackedBarParams {
    barWidth: number | 'auto';
    /** 群組之間的間距：'auto'（預設）為類別寬度的 30%，但不超過 10px（類別多時與長條同步縮小）；number 為固定像素 */
    barGroupPadding: number | 'auto';
    barRadius: number | boolean;
    /** 同一個類別並排的堆疊之間的間距（px）；只有一根堆疊時不使用 */
    barPadding: number;
}

interface BaseStackedBarContext {
  selection: d3.Selection<any, unknown, any, unknown>
  pluginName: string
  layerName: string
  computedData$: Observable<ComputedData<'grid'>>
  // 堆疊後有座標的資料（GridPlot 的 stackedAxesData$，含隱藏的資料）
  stackedAxesData$: Observable<ComputedStackedAxesDataGrid>
  // 每個類別並排的堆疊數量
  stackGroupAmount$: Observable<number>
  visibleComputedData$: Observable<ComputedDatumGrid[][]>
  seriesLabels$: Observable<string[]>
  SeriesDataMap$: Observable<Map<string, ComputedDatumGrid[]>>
  CategoryDataMap$: Observable<Map<string, ComputedDatumGrid[]>>
  baseStackedBarParams$: Observable<BaseStackedBarParams>
  pluginParams$: Observable<GridPlotPluginParams>
  styles$: Observable<GraphicStyles>
  gridAxesTransform$: Observable<TransformData>
  // 堆疊圖形群組的變形（GridPlot 的 stackedGraphicTransform$）
  gridGraphicTransform$: Observable<TransformData>
  gridGraphicReverseScale$: Observable<[number, number][]>
  gridAxesSize$: Observable<{
    width: number;
    height: number;
  }>
  gridHighlight$: Observable<ComputedDatumGrid[]>
  gridContainerPosition$: Observable<ContainerPositionScaled[]>
  isSeriesSeprate$: Observable<boolean>
  eventTrigger$: Subject<EventData<'grid'>>
}


export interface GraphicDatum extends ComputedStackedLayoutDatumGrid {
  _barStartY: number // bar的起點y座標（較小的一端）
  _barHeight: number // bar的高度
  _barOffsetX: number // 並排堆疊（stackGroups）時相對於類別中心的水平位移
}

interface RenderBarParams {
  graphicGSelection: d3.Selection<SVGGElement, unknown, any, any>
  rectClassName: string
  barData: GraphicDatum[][]
  zeroY: number
  // groupLabels: string[]
  // barScale: d3.ScalePoint<string>
  // params: BaseStackedBarParams
  styles: GraphicStyles
  barWidth: number
  transformedBarRadius: [number, number][]
  delayGroup: number
  transitionItem: number
  // isSeriesSeprate: boolean
}

type ClipPathDatum = {
  id: string;
  // x: number;
  // y: number;
  width: number;
  height: number;
}

// const pluginName = 'StackedBars'
// const rectClassName = createClassName(pluginName, 'rect')
// group的delay在動畫中的佔比（剩餘部份的時間為圖形本身的動畫時間，因為delay時間和最後一個group的動畫時間加總為1）
const groupDelayProportionOfDuration = 0.3

// barWidth 為 'auto' 時的長條寬度（計算方式見 utils/barLayout）
// stackAmount 為每個類別並排的堆疊數量（stackGroups），只有一根時不扣除 barPadding（與未分組時相同）
export function calcBarWidth ({ axisWidth, groupAmount, barGroupPadding = 0, stackAmount = 1, barPadding = 0 }: {
  axisWidth: number
  groupAmount: number
  barGroupPadding: number | 'auto'
  stackAmount?: number
  barPadding?: number
}) {
  return calcAutoBarWidth({
    axisWidth,
    groupAmount,
    barAmountOfGroup: stackAmount,
    barPadding: stackAmount > 1 ? barPadding : 0,
    barGroupPadding,
    maxGroupPadding: AUTO_BAR_GROUP_PADDING_MAX.stackedBar
  })
}

// 長條寬度（barWidth 參數為 number 時直接使用）；svg 與 canvas 版共用
export function resolveStackedBarWidth ({ params, pluginName, layerName, axisWidth, groupAmount, stackAmount }: {
  params: BaseStackedBarParams
  pluginName: string
  layerName: string
  axisWidth: number
  groupAmount: number
  stackAmount: number
}): number {
  const paramBarWidth = resolveDeprecatedZero(params.barWidth, `${pluginName}.${layerName}`, 'barWidth')
  return typeof paramBarWidth === 'number'
    ? paramBarWidth
    : calcBarWidth({
      axisWidth,
      groupAmount,
      barGroupPadding: params.barGroupPadding,
      stackAmount,
      barPadding: params.barPadding
    })
}

// 並排堆疊（stackGroups）時，第 stackGroupIndex 根相對於類別中心的位移；svg 與 canvas 版共用
export function calcStackedBarOffsetX ({ stackGroupIndex, stackAmount, barWidth, params }: {
  stackGroupIndex: number
  stackAmount: number
  barWidth: number
  params: BaseStackedBarParams
}): number {
  if (stackAmount <= 1) {
    return 0
  }
  const barPadding = resolveBarPadding({
    barPadding: params.barPadding ?? 0,
    barWidthParam: params.barWidth,
    barGroupPadding: params.barGroupPadding,
    barWidth
  })
  return (stackGroupIndex - (stackAmount - 1) / 2) * (barWidth + barPadding)
}

// function makeBarScale (barWidth: number, seriesLabels: string[], params: StackedBarsParams) {
//   const barHalfWidth = barWidth! / 2
//   const barGroupWidth = barWidth * seriesLabels.length + params.barPadding! * seriesLabels.length
//   return d3.scalePoint()
//     .domain(seriesLabels)
//     .range([-barGroupWidth / 2 + barHalfWidth, barGroupWidth / 2 - barHalfWidth])
// }

export function calcDelayGroup (barGroupAmount: number, totalDuration: number) {
  if (barGroupAmount <= 1) {
    // 一筆內計算會出錯所以不算
    return 0
  }
  return totalDuration / (barGroupAmount - 1) * groupDelayProportionOfDuration // 依group數量計算
}

export function calctransitionItem (barGroupAmount: number, totalDuration: number) {
  if (barGroupAmount <= 1) {
    // 一筆內不會有delay
    return totalDuration
  }
  return totalDuration * (1 - groupDelayProportionOfDuration) // delay後剩餘的時間
}

// 堆疊的圖形資料：起點、終點由 GridPlot 的堆疊計算決定（utils/stackLayout.ts）；canvas 版共用
// separateSeries 時堆疊計算不累加（起點為 0），同一個函式即可處理
export function calcStackedGraphicData ({ stackedAxesData, stackAmount, barWidth, params }: {
  stackedAxesData: ComputedStackedAxesDataGrid
  stackAmount: number
  barWidth: number
  params: BaseStackedBarParams
}): GraphicDatum[][] {
  return stackedAxesData.map(series => {
    return series.map(datum => {
      const visible = datum.visible && datum.value != null
      const startY = Math.min(datum.axisYStart, datum.axisY)
      return <GraphicDatum>{
        ...datum,
        _barStartY: startY,
        _barHeight: visible ? Math.abs(datum.axisY - datum.axisYStart) : 0,
        _barOffsetX: calcStackedBarOffsetX({ stackGroupIndex: datum.stackGroupIndex, stackAmount, barWidth, params })
      }
    })
  })
}

function renderRectBars ({ graphicGSelection, rectClassName, barData, zeroY, styles, barWidth, transformedBarRadius, delayGroup, transitionItem }: RenderBarParams) {
  
  const barHalfWidth = barWidth! / 2

  graphicGSelection
    .each((seriesData, seriesIndex, g) => {
      d3.select(g[seriesIndex])
        .selectAll<SVGGElement, ComputedDatumGrid>(`rect.${rectClassName}`)
        .data(barData[seriesIndex] ?? [], d => d.id)
        .join(
          enter => {
            // console.log('enter')
            return enter
              .append('rect')
              .classed(rectClassName, true)
              .attr('cursor', 'pointer')
              .attr('height', d => 1)
          },
          update => update,
          exit => exit.remove()
        )
        .attr('transform', (d, i) => `translate(${(d ? d.axisX + d._barOffsetX : 0) - barHalfWidth}, ${0})`)
        .attr('fill', d => d.color)
        .attr('y', d => zeroY)
        .attr('x', d =>0)
        .attr('width', barWidth!)
        .attr('rx', (transformedBarRadius[seriesIndex] ?? transformedBarRadius[0])?.[0] ?? 1)
        .attr('ry', (transformedBarRadius[seriesIndex] ?? transformedBarRadius[0])?.[1] ?? 1)
        .transition()
        .duration(transitionItem)
        .ease(getD3TransitionEase(styles.transitionEase))
        .delay((d, i) => d.categoryIndex * delayGroup)
        .attr('y', d => d._barStartY)
        .attr('height', d => d._barHeight > 0 ? Math.abs(d._barHeight) : 1) // 無值還是給一個 1 的高度
    })
  

  // const barGroup = graphicGSelection
  //   .selectAll<SVGGElement, ComputedDatumGrid[]>(`g.${gClassName}`)
  //   .data(data, (d, i) => groupLabels[i])
  //   .join(
  //     enter => {
  //       return enter
  //         .append('g')
  //         .classed(gClassName, true)
  //         .attr('cursor', 'pointer')
  //     },
  //     update => update,
  //     exit => exit.remove()
  //   )
  //   .attr('transform', (d, i) => `translate(${d[0] ? d[0].axisX : 0}, ${0})`)
  //   .each((d, i, g) => {
  //     const bars = d3.select(g[i])
  //       .selectAll<SVGGElement, ComputedDatumGrid>('g')
  //       .data(d, _d => _d.id)
  //       .join(
  //         enter => {
  //           return enter
  //             .append('g')
  //             .classed(gContentClassName, true)
  //         },
  //         update => update,
  //         exit => exit.remove()
  //       )
  //       .each((_d, _i, _g) => {
  //         const rect = d3.select(_g[_i])
  //           .selectAll<SVGRectElement, ComputedDatumGrid>('rect')
  //           .data([_d], _d => _d.id)
  //           .join(
  //             enter => {
  //               return enter
  //                 .append('rect')
  //                 .attr('y', d => zeroY)
  //                 .attr('height', d => 0)
  //             },
  //             update => update,
  //             exit => exit.remove()
  //           )
  //           .attr('rx', transformedBarRadius[0])
  //           .attr('ry', transformedBarRadius[1])
  //           .attr('fill', d => d.color)
  //           .attr('transform', `translate(${-barHalfWidth}, 0)`)
  //           .attr('x', d => 0)
  //           .attr('width', barWidth!)
  //           .transition()
  //           .duration(transitionItem)
  //           .ease(getD3TransitionEase(chartParams.transitionEase))
  //           .delay((d, i) => d.groupIndex * delayGroup)
  //           .attr('y', d => d._barStartY)
  //           .attr('height', d => Math.abs(d._barHeight))
  //       })
        
  //   })

  const graphicBarSelection: d3.Selection<SVGRectElement, ComputedDatumGrid, SVGGElement, unknown>  = graphicGSelection.selectAll(`rect.${rectClassName}`)


  return graphicBarSelection
}

function renderClipPath ({ defsSelection, clipPathData }: {
  defsSelection: d3.Selection<SVGDefsElement, any, any, any>
  clipPathData: ClipPathDatum[]
}) {
  const clipPath = defsSelection
    .selectAll<SVGClipPathElement, Layout>('clipPath')
    .data(clipPathData)
    .join(
      enter => {
        return enter
          .append('clipPath')
      },
      update => update,
      exit => exit.remove()
    )
    .attr('id', d => d.id)
    .each((d, i, g) => {
      const rect = d3.select(g[i])
        .selectAll<SVGRectElement, typeof d>('rect')
        .data([d])
        .join(
          enter => {
            return enter
              .append('rect')
          },
          update => update,
          exit => exit.remove()
        )
        .attr('x', 0)
        .attr('y', 0)
        .attr('width', _d => _d.width)
        .attr('height', _d => _d.height)
    })
}

function highlight ({ selection, ids, styles }: {
  selection: d3.Selection<any, ComputedDatumGrid, any, any>
  ids: string[]
  styles: GraphicStyles
}) {
  selection.interrupt('highlight')

  if (!ids.length) {
    // remove highlight
    selection
      .transition('highlight')
      .duration(200)
      .style('opacity', 1)
    return
  }
  
  selection
    .each((d, i, n) => {
      if (ids.includes(d.id)) {
        d3.select(n[i])
          .style('opacity', 1)
      } else {
        d3.select(n[i])
          .style('opacity', styles.unhighlightedOpacity)
      }
    })
}


export const createBaseStackedBar: BaseLayerFn<BaseStackedBarContext> = ({
  selection,
  pluginName,
  layerName,
  computedData$,
  stackedAxesData$,
  stackGroupAmount$,
  visibleComputedData$,
  seriesLabels$,
  SeriesDataMap$,
  CategoryDataMap$,
  baseStackedBarParams$,
  pluginParams$,
  styles$,
  gridAxesTransform$,
  gridGraphicTransform$,
  gridGraphicReverseScale$,
  gridAxesSize$,
  gridHighlight$,
  gridContainerPosition$,
  isSeriesSeprate$,
  eventTrigger$
}) => {

  const destroy$ = new Subject()

  const clipPathID = createUniID(pluginName, layerName, 'clipPath-box')
  const rectClassName = createClassName(pluginName, layerName, 'rect')

  const { 
    seriesSelection$,
    axesSelection$,
    defsSelection$,
    graphicGSelection$
  } = gridSelectionsObservable({
    selection,
    pluginName,
    layerName,
    clipPathID,
    seriesLabels$,
    gridContainerPosition$,
    gridAxesTransform$,
    gridGraphicTransform$
  })


  // 數值 0 的座標（動畫的起點）
  const zeroY$ = stackedAxesData$.pipe(
    takeUntil(destroy$),
    map(d => d[0] && d[0][0]
      ? d[0][0].axisY - d[0][0].axisYFromZero
      : 0),
    distinctUntilChanged()
  )

  const barWidth$ = combineLatest({
    computedData: computedData$,
    params: baseStackedBarParams$,
    axisSize: gridAxesSize$,
    stackAmount: stackGroupAmount$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d),
    map(data => resolveStackedBarWidth({
      params: data.params,
      pluginName,
      layerName,
      axisWidth: data.axisSize.width,
      groupAmount: data.computedData[0] ? data.computedData[0].length : 0,
      stackAmount: data.stackAmount
    })),
    distinctUntilChanged()
  )

  // 圓角的值 [rx, ry]
  const transformedBarRadius$: Observable<[number, number][]> = combineLatest({
    computedData: computedData$,
    // gridGraphicTransform: gridGraphicTransform$,
    barWidth: barWidth$,
    params: baseStackedBarParams$,
    gridGraphicReverseScale: gridGraphicReverseScale$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async data => data),
    map(data => {
      const barHalfWidth = data.barWidth! / 2
      const radius = data.params.barRadius === true ? barHalfWidth
        : data.params.barRadius === false ? 0
        : typeof data.params.barRadius == 'number' ? data.params.barRadius
        : 0

      return data.computedData.map((series, seriesIndex) => {
        const gridGraphicReverseScale = data.gridGraphicReverseScale[seriesIndex] ?? data.gridGraphicReverseScale[0]

        const transformedRx = radius * gridGraphicReverseScale[0]
        const transformedRy = radius * gridGraphicReverseScale[1]

        return [transformedRx, transformedRy]
      })
    })
  )

  // const seriesLabels$ = visibleComputedData$.pipe(
  //   takeUntil(destroy$),
  //   map(data => {
  //     const SeriesLabelSet: Set<string> = new Set()
  //     data.forEach(d => {
  //       d.forEach(_d => {
  //         SeriesLabelSet.add(_d.seriesLabel)
  //       })
  //     })
  //     return Array.from(SeriesLabelSet)
  //   })
  // )

  const groupLabels$ = visibleComputedData$.pipe(
    takeUntil(destroy$),
    map(data => {
      const GroupLabelSet: Set<string> = new Set()
      data.forEach(d => {
        d.forEach(_d => {
          GroupLabelSet.add(_d.category)
        })
      })
      return Array.from(GroupLabelSet)
    }),
    shareReplay(1)
  )

  const transitionDuration$ = styles$.pipe(
    takeUntil(destroy$),
    map(d => d.transitionDuration),
    distinctUntilChanged()
  )

  const delayGroup$ = new Observable<number>(subscriber => {
    combineLatest({
      groupLabels: groupLabels$,
      transitionDuration: transitionDuration$,
    }).pipe(
      switchMap(async d => d)
    ).subscribe(data => {
      const delay = calcDelayGroup(data.groupLabels.length, data.transitionDuration)
      subscriber.next(delay)
    })
  }).pipe(
    takeUntil(destroy$),
    distinctUntilChanged()
  )

  const transitionItem$ = new Observable<number>(subscriber => {
    combineLatest({
      groupLabels: groupLabels$,
      transitionDuration: transitionDuration$
    }).pipe(
      switchMap(async d => d)
    ).subscribe(data => {
      const transition = calctransitionItem(data.groupLabels.length, data.transitionDuration)
      subscriber.next(transition)
    })
  }).pipe(
    takeUntil(destroy$),
    distinctUntilChanged()
  )

  // const transposedVisibleData$: Observable<ComputedDataGrid> = visibleComputedData$.pipe(
  //   takeUntil(destroy$),
  //   map(data => {
  //     console.log('visibleComputedData', data)
  //     // 取得原始陣列的維度
  //     const rows = data.length;
  //     const cols = data.reduce((prev, current) => {
  //       return Math.max(prev, current.length)
  //     }, 0)

  //     // 初始化轉換後的陣列
  //     const transposedArray = new Array(cols).fill(null).map(() => new Array(rows).fill(null))

  //     // 遍歷原始陣列，進行轉換
  //     for (let i = 0; i < rows; i++) {
  //         for (let j = 0; j < cols; j++) {
  //             transposedArray[j][i] = data[i][j]
  //         }
  //     }
  //     return transposedArray
  //   })
  // )

  const groupScaleDomain$ = combineLatest({
    computedData: computedData$,
    pluginParams: pluginParams$,
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d),
    map(data => {
      const groupMin = 0
      const groupMax = data.computedData[0] ? data.computedData[0].length - 1 : 0
      // const groupScaleDomainMin = data.dataFormatter.categoryAxis.scaleDomain[0] === 'auto'
      //   ? groupMin // - data.dataFormatter.categoryAxis.scalePadding
      //   : data.dataFormatter.categoryAxis.scaleDomain[0] as number // - data.dataFormatter.categoryAxis.scalePadding
      const groupScaleDomainMin = data.pluginParams.categoryScale.scaleDomain[0]
      const groupScaleDomainMax = data.pluginParams.categoryScale.scaleDomain[1] === 'max'
        ? groupMax // + data.pluginParams.categoryScale.scalePadding
        : data.pluginParams.categoryScale.scaleDomain[1] as number // + data.pluginParams.categoryScale.scalePadding

      return [groupScaleDomainMin, groupScaleDomainMax]
    })
  )

  const graphicData$ = combineLatest({
    stackedAxesData: stackedAxesData$,
    stackAmount: stackGroupAmount$,
    barWidth: barWidth$,
    params: baseStackedBarParams$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d),
    map(data => calcStackedGraphicData(data))
  )

  combineLatest({
    defsSelection: defsSelection$,
    gridAxesSize: gridAxesSize$,
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d)
  ).subscribe(data => {
    const clipPathData = [{
      id: clipPathID,
      width: data.gridAxesSize.width,
      height: data.gridAxesSize.height
    }]
    renderClipPath({
      defsSelection: data.defsSelection,
      clipPathData
    })
  })

  const highlightTarget$ = styles$.pipe(
    takeUntil(destroy$),
    map(d => d.highlightTarget),
    distinctUntilChanged()
  )

  const barSelection$ = combineLatest({
    graphicGSelection: graphicGSelection$,
    graphicData: graphicData$,
    zeroY: zeroY$,
    groupLabels: groupLabels$,
    // barScale: barScale$,
    params: baseStackedBarParams$,
    styles: styles$,
    highlightTarget: highlightTarget$,
    barWidth: barWidth$,
    transformedBarRadius: transformedBarRadius$,
    delayGroup: delayGroup$,
    transitionItem: transitionItem$,
    isSeriesSeprate: isSeriesSeprate$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async (d) => d),
    map(data => {
      return renderRectBars({
        graphicGSelection: data.graphicGSelection,
        rectClassName,
        barData: data.graphicData,
        zeroY: data.zeroY,
        // groupLabels: data.groupLabels,
        // barScale: data.barScale,
        // params: data.params,
        styles: data.styles,
        barWidth: data.barWidth,
        transformedBarRadius: data.transformedBarRadius,
        delayGroup: data.delayGroup,
        transitionItem: data.transitionItem,
        // isSeriesSeprate: data.isSeriesSeprate
      })
    })
  )

  combineLatest({
    barSelection: barSelection$,
    computedData: computedData$,
    highlightTarget: highlightTarget$,
    SeriesDataMap: SeriesDataMap$,
    CategoryDataMap: CategoryDataMap$,
  }).subscribe(data => {

    data.barSelection!
      .on('mouseover', (event, datum) => {
        event.stopPropagation()

        eventTrigger$.next({
          // type: 'grid',
          // eventName: 'mouseover',
          // pluginName,
          // highlightTarget: data.highlightTarget,
          // datum,
          // gridIndex: datum.gridIndex,
          // series: data.SeriesDataMap.get(datum.seriesLabel)!,
          // seriesIndex: datum.seriesIndex,
          // seriesLabel: datum.seriesLabel,
          // group: data.CategoryDataMap.get(datum.groupLabel)!,
          // groupIndex: datum.groupIndex,
          // groupLabel: datum.groupLabel,
          // event,
          // data: data.computedData
          eventName: 'mouseover',
          pluginName,
          layerName,
          target: datum,
          event
        })
      })
      .on('mousemove', (event, datum) => {
        event.stopPropagation()

        eventTrigger$.next({
          // type: 'grid',
          // eventName: 'mousemove',
          // pluginName,
          // highlightTarget: data.highlightTarget,
          // datum,
          // gridIndex: datum.gridIndex,
          // series: data.SeriesDataMap.get(datum.seriesLabel)!,
          // seriesIndex: datum.seriesIndex,
          // seriesLabel: datum.seriesLabel,
          // group: data.CategoryDataMap.get(datum.groupLabel)!,
          // groupIndex: datum.groupIndex,
          // groupLabel: datum.groupLabel,
          // event,
          // data: data.computedData
          eventName: 'mousemove',
          pluginName,
          layerName,
          target: datum,
          event
        })
      })
      .on('mouseout', (event, datum) => {
        event.stopPropagation()

        eventTrigger$.next({
          // type: 'grid',
          // eventName: 'mouseout',
          // pluginName,
          // highlightTarget: data.highlightTarget,
          // datum,
          // gridIndex: datum.gridIndex,
          // series: data.SeriesDataMap.get(datum.seriesLabel)!,
          // seriesIndex: datum.seriesIndex,
          // seriesLabel: datum.seriesLabel,
          // group: data.CategoryDataMap.get(datum.groupLabel)!,
          // groupIndex: datum.groupIndex,
          // groupLabel: datum.groupLabel,
          // event,
          // data: data.computedData
          eventName: 'mouseout',
          pluginName,
          layerName,
          target: datum,
          event
        })
      })
      .on('click', (event, datum) => {
        event.stopPropagation()

        eventTrigger$.next({
          // type: 'grid',
          // eventName: 'click',
          // pluginName,
          // highlightTarget: data.highlightTarget,
          // datum,
          // gridIndex: datum.gridIndex,
          // series: data.SeriesDataMap.get(datum.seriesLabel)!,
          // seriesIndex: datum.seriesIndex,
          // seriesLabel: datum.seriesLabel,
          // group: data.CategoryDataMap.get(datum.groupLabel)!,
          // groupIndex: datum.groupIndex,
          // groupLabel: datum.groupLabel,
          // event,
          // data: data.computedData
          eventName: 'click',
          pluginName,
          layerName,
          target: datum,
          event
        })
      })

  })

  // const datumList$ = computedData$.pipe(
  //   takeUntil(destroy$),
  //   map(d => d.flat())
  // )
  // const highlight$ = highlightObservable({ datumList$, chartParams$, eventTrigger$: store.eventTrigger$ })
  
  combineLatest({
    barSelection: barSelection$,
    highlight: gridHighlight$.pipe(
      map(data => data.map(d => d.id))
    ),
    styles: styles$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d)
  ).subscribe(data => {
    highlight({
      selection: data.barSelection,
      ids: data.highlight,
      styles: data.styles
    })
  })

  return () => {
    destroy$.next(undefined)
  }
}