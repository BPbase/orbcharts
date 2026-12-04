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
import type { ComputedLayoutDatumGrid, ComputedAxesDataGrid, GridPlotPluginParams } from '../plugins/GridPlot/types'
import { getD3TransitionEase } from '../utils/d3Utils'
import { createClassName, createUniID } from '../utils/orbchartsUtils'
import { gridSelectionsObservable } from '../utils/gridObservables'
import { shareReplay } from 'rxjs/operators'
import { resolveDeprecatedZero } from '../utils/autoTicks'
import { calcAutoBarWidth, AUTO_BAR_GROUP_PADDING_MAX } from '../utils/barLayout'

export interface BaseStackedBarParams {
    barWidth: number | 'auto';
    /** 群組之間的間距：'auto'（預設）為類別寬度的 30%，但不超過 10px（類別多時與長條同步縮小）；number 為固定像素 */
    barGroupPadding: number | 'auto';
    barRadius: number | boolean;
}

interface BaseStackedBarContext {
  selection: d3.Selection<any, unknown, any, unknown>
  pluginName: string
  layerName: string
  computedData$: Observable<ComputedData<'grid'>>
  computedAxesData$: Observable<ComputedAxesDataGrid>
  visibleComputedData$: Observable<ComputedDatumGrid[][]>
  visibleComputedAxesData$: Observable<ComputedAxesDataGrid>
  filteredMinMaxValue$: Observable<[number, number]>
  filteredStackedMinMaxValue$: Observable<[number, number]>
  seriesLabels$: Observable<string[]>
  SeriesDataMap$: Observable<Map<string, ComputedDatumGrid[]>>
  CategoryDataMap$: Observable<Map<string, ComputedDatumGrid[]>>
  baseStackedBarParams$: Observable<BaseStackedBarParams>
  pluginParams$: Observable<GridPlotPluginParams>
  styles$: Observable<GraphicStyles>
  gridAxesTransform$: Observable<TransformData>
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


export interface GraphicDatum extends ComputedLayoutDatumGrid {
  _barStartY: number // bar的起點y座標
  _barHeight: number // bar的高度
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
export function calcBarWidth ({ axisWidth, groupAmount, barGroupPadding = 0 }: {
  axisWidth: number
  groupAmount: number
  barGroupPadding: number | 'auto'
}) {
  return calcAutoBarWidth({
    axisWidth,
    groupAmount,
    barGroupPadding,
    maxGroupPadding: AUTO_BAR_GROUP_PADDING_MAX.stackedBar
  })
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

// 堆疊的圖形資料：依 series 順序逐一累加每個類別的高度（canvas 版共用）
export function calcStackedGraphicData (computedAxesData: ComputedAxesDataGrid, yRatio: number, zeroY: number): GraphicDatum[][] {
  let accYArr: number[] = computedAxesData[0]
    ? computedAxesData[0].map(() => zeroY)
    : []
  return computedAxesData.map((series, seriesIndex) => {
    return series.map((datum, groupIndex) => {
      if (!accYArr[groupIndex]) {
        accYArr[groupIndex] = 0
      }
      const _barStartY = accYArr[groupIndex] // 前一次的累加高度
      let _barHeight = 0
      if (datum.visible) {
        _barHeight = datum.axisYFromZero * yRatio
        accYArr[groupIndex] = accYArr[groupIndex] + _barHeight // 累加高度
      }
      return <GraphicDatum>{
        ...datum,
        _barStartY,
        _barHeight
      }
    })
  })
}

// 不堆疊（series 分開）的圖形資料（canvas 版共用）
export function calcNoneStackedGraphicData (computedAxesData: ComputedAxesDataGrid, zeroY: number): GraphicDatum[][] {
  return computedAxesData.map((series, seriesIndex) => {
    return series.map((datum, groupIndex) => {
      return <GraphicDatum>{
        ...datum,
        _barStartY: zeroY,
        _barHeight: datum.axisYFromZero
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
        .attr('transform', (d, i) => `translate(${(d ? d.axisX : 0) - barHalfWidth}, ${0})`)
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
  computedAxesData$,
  visibleComputedData$,
  visibleComputedAxesData$,
  filteredMinMaxValue$,
  filteredStackedMinMaxValue$,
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


  const zeroY$ = visibleComputedAxesData$.pipe(
    takeUntil(destroy$),
    map(d => d[0] && d[0][0]
      ? d[0][0].axisY - d[0][0].axisYFromZero
      : 0),
    distinctUntilChanged()
  )

  const barWidth$ = combineLatest({
    computedData: computedData$,
    // visibleComputedData: visibleComputedData$,
    params: baseStackedBarParams$,
    axisSize: gridAxesSize$,
    isSeriesSeprate: isSeriesSeprate$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d),
    map(data => {
      const paramBarWidth = resolveDeprecatedZero(data.params.barWidth, `${pluginName}.${layerName}`, 'barWidth')
      const barWidth = typeof paramBarWidth === 'number'
        ? paramBarWidth
        : calcBarWidth({
          axisWidth: data.axisSize.width,
          groupAmount: data.computedData[0] ? data.computedData[0].length : 0,
          barGroupPadding: data.params.barGroupPadding
        })
      return barWidth
    }),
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

  // 堆疊後的高度對應圖軸的比例（最大值/最大值所在group的總和）
  const yRatio$ = combineLatest({
    // visibleComputedAxesData: visibleComputedAxesData$,
    // groupScaleDomain: groupScaleDomain$
    filteredMinMaxValue: filteredMinMaxValue$,
    filteredStackedMinMaxValue: filteredStackedMinMaxValue$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d),
    map(data => {
      // const groupScaleDomainMin = data.groupScaleDomain[0]
      // const groupScaleDomainMax = data.groupScaleDomain[1]
      // // 只選取group篩選範圍內的資料
      // const filteredData = data.visibleComputedAxesData
      //   .map(d => {
      //     return d.filter((_d, i) => {
      //       return _d.groupIndex >= groupScaleDomainMin && _d.groupIndex <= groupScaleDomainMax
      //     })
      //   })
      
      // const filteredDataList = filteredData.flat()
      // if (filteredDataList.length <= 1) {
      //   return 1
      // }
      
      // const maxValueDatum = filteredDataList.reduce((max, current) => {
      //   return current.value > max.value ? current : max;
      // }, filteredDataList[0])
      // const maxValueGroupIndex = maxValueDatum.groupIndex
      // const maxValueGroupSum = filteredDataList
      //   .filter(d => d.groupIndex === maxValueGroupIndex)
      //   .reduce((sum, current) => {
      //     return sum + current.value
      //   }, 0)
      // return maxValueDatum.value / maxValueGroupSum
      return data.filteredMinMaxValue[1] / data.filteredStackedMinMaxValue[1]
    })
  )

  const stackedData$ = combineLatest({
    computedAxesData: computedAxesData$,
    yRatio: yRatio$,
    zeroY: zeroY$
  }).pipe(
    takeUntil(destroy$),
    map(data => calcStackedGraphicData(data.computedAxesData, data.yRatio, data.zeroY))
  )

  const noneStackedData$ = combineLatest({
    computedAxesData: computedAxesData$,
    // yRatio: yRatio$,
    zeroY: zeroY$
  }).pipe(
    takeUntil(destroy$),
    map(data => calcNoneStackedGraphicData(data.computedAxesData, data.zeroY))
  )

  const graphicData$ = isSeriesSeprate$.pipe(
    switchMap(isSeriesSeprate => {
      return iif(() => isSeriesSeprate, noneStackedData$, stackedData$)
    })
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