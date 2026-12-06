import * as d3 from 'd3'
import {
  combineLatest,
  map,
  debounceTime,
  switchMap,
  takeUntil,
  distinctUntilChanged,
  shareReplay,
  Observable,
  Subject } from 'rxjs'
import type { BaseLayerFn } from '../types/BaseLayer'
import type { EventData } from '@orbcharts/core'
import type {
  ComputedDatumGrid,
  ComputedData,
  ContainerPositionScaled,
  Layout,
  TransformData, 
  GraphicStyles} from '../types'
import type { ComputedAxesDataGrid } from '../plugins/GridPlot/types'
import { getD3TransitionEase } from '../utils/d3Utils'
import { createClassName, createUniID } from '../utils/orbchartsUtils'
import { gridSelectionsObservable } from '../utils/gridObservables'
import { resolveDeprecatedZero } from '../utils/autoTicks'
import { calcAutoBarWidth, resolveBarPadding, AUTO_BAR_GROUP_PADDING_MAX, getVisibleSeriesLabels } from '../utils/barLayout'

export interface BaseBarParams {
    groupLayout?: 'compact' | 'fixed';
    barWidth: number | 'auto';
    barPadding: number;
    /** 群組之間的間距：'auto'（預設）為類別寬度的 30%，但不超過 40px（類別多時與長條同步縮小）；number 為固定像素 */
    barGroupPadding: number | 'auto';
    barRadius: number | boolean;
}

interface BaseBarContext {
  selection: d3.Selection<any, unknown, any, unknown>
  pluginName: string
  layerName: string
  computedData$: Observable<ComputedData<'grid'>>
  visibleComputedData$: Observable<ComputedDatumGrid[][]>
  visibleComputedAxesData$: Observable<ComputedAxesDataGrid>
  seriesLabels$: Observable<string[]>
  SeriesDataMap$: Observable<Map<string, ComputedDatumGrid[]>>
  CategoryDataMap$: Observable<Map<string, ComputedDatumGrid[]>>
  baseBarParams$: Observable<BaseBarParams>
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
  styles$: Observable<GraphicStyles>
  eventTrigger$: Subject<EventData<'grid'>>
}

interface RenderBarParams {
  graphicGSelection: d3.Selection<SVGGElement, string, any, any>
  rectClassName: string
  visibleComputedAxesData: ComputedAxesDataGrid
  zeroHeight: number
  zeroYArr: number[]
  barScale: (datum: ComputedDatumGrid) => number
  styles: GraphicStyles
  barWidth: number
  transformedBarRadius: [number, number][]
  delayGroup: number
  transitionItem: number
  isSeriesSeprate: boolean
}

type ClipPathDatum = {
  id: string;
  // x: number;
  // y: number;
  width: number;
  height: number;
}

// const pluginName = 'Bars'
// const rectClassName = createClassName(pluginName, 'rect')
// group的delay在動畫中的佔比（剩餘部份的時間為圖形本身的動畫時間，因為delay時間和最後一個group的動畫時間加總為1）
const groupDelayProportionOfDuration = 0.3

// barWidth 為 'auto' 時的長條寬度（計算方式見 utils/barLayout）
export function calcBarWidth ({ axisWidth, groupAmount, barAmountOfGroup, barPadding = 0, barGroupPadding = 0 }: {
  axisWidth: number
  groupAmount: number
  barAmountOfGroup: number
  barPadding: number
  barGroupPadding: number | 'auto'
}) {
  return calcAutoBarWidth({
    axisWidth,
    groupAmount,
    barAmountOfGroup,
    barPadding,
    barGroupPadding,
    maxGroupPadding: AUTO_BAR_GROUP_PADDING_MAX.bar
  })
}

export function makeBarScale (barWidth: number, seriesLabels: string[], params: BaseBarParams) {
  const barHalfWidth = barWidth! / 2
  // 長條之間實際使用的間距（barWidth、barGroupPadding 皆為 'auto' 時會隨長條寬度縮小）
  const barPadding = resolveBarPadding({
    barPadding: params.barPadding,
    barWidthParam: params.barWidth,
    barGroupPadding: params.barGroupPadding,
    barWidth
  })
  const barGroupWidth = barWidth * seriesLabels.length + barPadding * seriesLabels.length
  return d3.scalePoint()
    .domain(seriesLabels)
    .range([-barGroupWidth / 2 + barHalfWidth, barGroupWidth / 2 - barHalfWidth])
}

/** Resolve width once across categories, then center each category's occupied slots. */
export function groupedBarLayout (visible: Pick<ComputedDatumGrid, 'categoryIndex' | 'series' | 'value'>[][], series: string[], params: BaseBarParams,
  axisWidth: number, groupAmount: number, separate: boolean) {
  const labels = getVisibleSeriesLabels(series, visible)
  const byCategory = new Map<number, Set<string>>()
  let slots = 1
  if (!separate && params.groupLayout === 'compact') {
    // Grid rows already follow the encoded series order. Repeated observations share a slot.
    for (const rows of visible) {
      for (const d of rows) {
        if (d.value == null) continue
        let group = byCategory.get(d.categoryIndex)
        if (!group) {
          group = new Set()
          byCategory.set(d.categoryIndex, group)
        }
        group.add(d.series)
        slots = Math.max(slots, group.size)
      }
    }
  } else if (!separate) {
    slots = labels.length
  }
  const width = typeof params.barWidth === 'number' && params.barWidth !== 0 ? params.barWidth : calcBarWidth({
    axisWidth, groupAmount, barAmountOfGroup: slots, barPadding: params.barPadding, barGroupPadding: params.barGroupPadding
  })
  const fixed = makeBarScale(width, labels, params)
  const scales = new Map(Array.from(byCategory, ([category, names]) => [category, makeBarScale(width, [...names], params)]))
  const offset = (d: Pick<ComputedDatumGrid, 'categoryIndex' | 'series'>) => separate ? 0 : ((scales.get(d.categoryIndex) ?? fixed)(d.series) ?? 0)
  return { width, offset }
}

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
// let _data: ComputedDatumGrid[][] = []

function renderRectBars ({ graphicGSelection, rectClassName, visibleComputedAxesData, zeroYArr, barScale, styles, barWidth, transformedBarRadius, delayGroup, transitionItem, isSeriesSeprate, zeroHeight }: RenderBarParams) {

  const barHalfWidth = barWidth! / 2

  graphicGSelection
    .each((seriesData, seriesIndex, g) => {
      d3.select(g[seriesIndex])
        .selectAll<SVGGElement, ComputedDatumGrid>(`rect.${rectClassName}`)
        .data(visibleComputedAxesData[seriesIndex] ?? [], d => d.id)
        .join(
          enter => {
            // console.log('enter')
            return enter
              .append('rect')
              .classed(rectClassName, true)
              .attr('cursor', 'pointer')
              .attr('height', d => d.value === 0 ? zeroHeight : 1)
          },
          update => update,
          exit => exit.remove()
        )
        .attr('transform', (d, i) => `translate(${(d ? d.axisX : 0) - barHalfWidth}, ${0})`)
        .attr('fill', d => d.color)
        .attr('y', d => d.axisY < zeroYArr[seriesIndex] ? d.axisY : zeroYArr[seriesIndex])
        .attr('x', d => isSeriesSeprate ? 0 : barScale(d))
        .attr('width', barWidth!)
        .attr('rx', (transformedBarRadius[seriesIndex] ?? transformedBarRadius[0])?.[0] ?? 1)
        .attr('ry', (transformedBarRadius[seriesIndex] ?? transformedBarRadius[0])?.[1] ?? 1)
        .transition()
        .duration(transitionItem)
        .ease(getD3TransitionEase(styles.transitionEase))
        .delay((d, i) => d.categoryIndex * delayGroup)
        .attr('height', d => Math.abs(d.axisYFromZero) || zeroHeight)
    })


  // graphicGSelection
  //   .each((d, seriesIndex, g) => {
  //     d3.select(g[seriesIndex])
  //       .selectAll<SVGGElement, ComputedDatumGrid>(`g.${barClassName}`)
  //       .data(computedData[seriesIndex], d => d.seriesIndex)
  //       .join('g')
  //       .classed(barClassName, true)
  //       .attr('transform', (d, i) => `translate(${d ? d.axisX : 0}, ${0})`)
  //       .each((datum, i, g) => {
  //         d3.select(g[i])
  //           .selectAll<SVGRectElement, ComputedDatumGrid>(`rect.${rectClassName}`)
  //           .data([computedData[seriesIndex][i]], d => d.id)
  //           .join(
  //             enter => {
  //               return enter
  //                 .append('rect')
  //                 .classed(rectClassName, true)
  //                 .attr('height', d => 0)
  //             },
  //             update => update,
  //             exit => exit.remove()
  //           )
  //           .attr('cursor', 'pointer')
  //           .attr('fill', d => d.color)
  //           .attr('y', d => d.axisY < zeroYArr[seriesIndex] ? d.axisY : zeroYArr[seriesIndex])
  //           .attr('x', d => isSeriesSeprate ? 0 : barScale(d.seriesLabel)!)
  //           .attr('width', barWidth!)
  //           .attr('transform', `translate(${-barHalfWidth}, 0)`)
  //           // .attr('rx', params.barRadius == true ? barHalfWidth
  //           //   : params.barRadius == false ? 0
  //           //   : typeof params.barRadius == 'number' ? params.barRadius
  //           //   : 0)
  //           .attr('rx', transformedBarRadius[0])
  //           .attr('ry', transformedBarRadius[1])
  //           .transition()
  //           .duration(transitionItem)
  //           .ease(getD3TransitionEase(chartParams.transitionEase))
  //           .delay((d, i) => d.groupIndex * delayGroup)
  //           .attr('height', d => Math.abs(d.axisYFromZero))
  //       })
  //   })

  const graphicBarSelection: d3.Selection<SVGRectElement, ComputedDatumGrid, SVGGElement, unknown> = graphicGSelection.selectAll(`rect.${rectClassName}`)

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


export const createBaseBar: BaseLayerFn<BaseBarContext> = ({
  selection,
  pluginName,
  layerName,
  computedData$,
  visibleComputedData$,
  visibleComputedAxesData$,
  seriesLabels$,
  SeriesDataMap$,
  CategoryDataMap$,
  baseBarParams$,
  gridAxesTransform$,
  gridGraphicTransform$,
  gridGraphicReverseScale$,
  gridAxesSize$,
  gridHighlight$,
  gridContainerPosition$,
  isSeriesSeprate$,
  styles$,
  eventTrigger$
}) => {

  const destroy$ = new Subject()

  const clipPathID = createUniID(pluginName, layerName, 'clipPath-box')
  const rectClassName = createClassName(pluginName, layerName, 'rect')
  
  // const seriesSelection$ = computedData$.pipe(
  //   takeUntil(destroy$),
  //   distinctUntilChanged((a, b) => {
  //     // 只有當series的數量改變時，才重新計算
  //     return a.length === b.length
  //   }),
  //   map((computedData, i) => {
  //     return selection
  //       .selectAll<SVGGElement, ComputedDatumGrid[]>(`g.${seriesClassName}`)
  //       .data(computedData, d => d[0] ? d[0].seriesIndex : i)
  //       .join(
  //         enter => {
  //           return enter
  //             .append('g')
  //             .classed(seriesClassName, true)
  //             .each((d, i, g) => {
  //               const axesSelection = d3.select(g[i])
  //                 .selectAll<SVGGElement, ComputedDatumGrid[]>(`g.${axesClassName}`)
  //                 .data([i])
  //                 .join(
  //                   enter => {
  //                     return enter
  //                       .append('g')
  //                       .classed(axesClassName, true)
  //                       .attr('clip-path', `url(#${clipPathID})`)
  //                       .each((d, i, g) => {
  //                         const defsSelection = d3.select(g[i])
  //                           .selectAll<SVGDefsElement, any>('defs')
  //                           .data([i])
  //                           .join('defs')
            
  //                         const graphicGSelection = d3.select(g[i])
  //                           .selectAll<SVGGElement, any>('g')
  //                           .data([i])
  //                           .join('g')
  //                           .classed(graphicClassName, true)
  //                       })
  //                   },
  //                   update => update,
  //                   exit => exit.remove()
  //                 )
  //             })
  //         },
  //         update => update,
  //         exit => exit.remove()
  //       )
  //   })
  // )

  // combineLatest({
  //   seriesSelection: seriesSelection$,
  //   gridContainerPosition: gridContainerPosition$                                                                                                                                                                                       
  // }).pipe(
  //   takeUntil(destroy$),
  //   debounceTime(0)
  // ).subscribe(data => {
  //   data.seriesSelection
  //     .transition()
  //     .attr('transform', (d, i) => {
  //       const translate = data.gridContainerPosition[i].translate
  //       const scale = data.gridContainerPosition[i].scale
  //       return `translate(${translate[0]}, ${translate[1]}) scale(${scale[0]}, ${scale[1]})`
  //     })
  // })


  // const axesSelection$ = combineLatest({
  //   seriesSelection: seriesSelection$,
  //   gridAxesTransform: gridAxesTransform$
  // }).pipe(
  //   takeUntil(destroy$),
  //   debounceTime(0),
  //   map(data => {
  //     return data.seriesSelection
  //       .select<SVGGElement>(`g.${axesClassName}`)
  //       .style('transform', data.gridAxesTransform.value)
  //   })
  // )
  // const defsSelection$ = axesSelection$.pipe(
  //   takeUntil(destroy$),
  //   map(axesSelection => {
  //     return axesSelection.select<SVGDefsElement>('defs')
  //   })
  // )
  // const graphicGSelection$ = combineLatest({
  //   axesSelection: axesSelection$,
  //   gridGraphicTransform: gridGraphicTransform$
  // }).pipe(
  //   takeUntil(destroy$),
  //   debounceTime(0),
  //   map(data => {
  //     const graphicGSelection = data.axesSelection
  //       .select<SVGGElement>(`g.${graphicClassName}`)
  //     graphicGSelection
  //       .transition()
  //       .duration(50)
  //       .style('transform', data.gridGraphicTransform.value)
  //     return graphicGSelection
  //   })
  // )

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

  const zeroYArr$ = visibleComputedAxesData$.pipe(
    takeUntil(destroy$),
    map(data => {
      return data.map(d => {
        return d[0] ? d[0].axisY - d[0].axisYFromZero : 0
      })
    }),
    distinctUntilChanged()
  )

  const groupLayout$ = combineLatest({
    computed: computedData$, visible: visibleComputedData$, series: seriesLabels$,
    params: baseBarParams$, size: gridAxesSize$, separate: isSeriesSeprate$
  }).pipe(
    debounceTime(0),
    map(({ computed, visible, series, params, size, separate }) => {
      resolveDeprecatedZero(params.barWidth, `${pluginName}.${layerName}`, 'barWidth')
      return groupedBarLayout(visible, series, params, size.width, computed[0]?.length ?? 0, separate)
    }),
    shareReplay({ bufferSize: 1, refCount: true })
  )
  const barWidth$ = groupLayout$.pipe(map(layout => layout.width), distinctUntilChanged())

  // 圓角的值 [rx, ry]
  const transformedBarRadius$: Observable<[number, number][]> = combineLatest({
    computedData: computedData$,
    // gridGraphicTransform: gridGraphicTransform$,
    barWidth: barWidth$,
    params: baseBarParams$,
    // gridContainerPosition: gridContainerPosition$,
    // gridAxesTransform: gridAxesTransform$
    gridGraphicReverseScale: gridGraphicReverseScale$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0),
    map(data => {
      const barHalfWidth = data.barWidth! / 2
      const radius = data.params.barRadius === true ? barHalfWidth
        : data.params.barRadius === false ? 0
        : typeof data.params.barRadius == 'number' ? data.params.barRadius
        : 0
      
      return data.computedData.map((series, seriesIndex) => {
        const gridGraphicReverseScale = data.gridGraphicReverseScale[seriesIndex] ?? data.gridGraphicReverseScale[0]

        let transformedRx = radius * gridGraphicReverseScale[0]
        let transformedRy = radius * gridGraphicReverseScale[1]
        // if (radius == 0) {
        //   transformedRx = 0
        //   transformedRy = 0
        // } else if (data.gridAxesTransform.rotate == 0) {
        //   transformedRx = radius
        //     // 抵消外層scale的變型
        //     / data.gridGraphicTransform.scale[0] / data.gridContainerPosition[0].scale[0]
        //   transformedRy = radius
        //     // 抵消外層scale的變型
        //     / data.gridGraphicTransform.scale[1] / data.gridContainerPosition[0].scale[1]
        // } else if (data.gridAxesTransform.rotate != 0) {
        //   transformedRx = radius
        //     // 抵消外層scale的變型，由於有90度的旋轉，所以外層 (container) x和y的scale要互換
        //     / data.gridGraphicTransform.scale[0] / data.gridContainerPosition[0].scale[1]
        //   transformedRy = radius
        //     // 抵消外層scale的變型，由於有90度的旋轉，所以外層 (container) x和y的scale要互換
        //     / data.gridGraphicTransform.scale[1] / data.gridContainerPosition[0].scale[0]
        // }
        
        // 如果計算出來的x圓角值大於寬度一半則進行修正
        if (transformedRx > barHalfWidth) {
          const rScale = barHalfWidth / transformedRx
          transformedRx = transformedRx * rScale
          transformedRy = transformedRy * rScale
        }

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

  const categoryLabels$ = visibleComputedData$.pipe(
    takeUntil(destroy$),
    map(data => {
      const GroupLabelSet: Set<string> = new Set()
      data.forEach(d => {
        d.forEach(_d => {
          GroupLabelSet.add(_d.category)
        })
      })
      return Array.from(GroupLabelSet)
    })
  )

  const transitionDuration$ = styles$.pipe(
    takeUntil(destroy$),
    map(d => d.transitionDuration),
    distinctUntilChanged()
  )

  const delayGroup$ = new Observable<number>(subscriber => {
    combineLatest({
      categoryLabels: categoryLabels$,
      transitionDuration: transitionDuration$,
    }).pipe(
      debounceTime(0)
    ).subscribe(data => {
      const delay = calcDelayGroup(data.categoryLabels.length, data.transitionDuration)
      subscriber.next(delay)
    })
  }).pipe(
    takeUntil(destroy$),
    distinctUntilChanged()
  )

  const transitionItem$ = new Observable<number>(subscriber => {
    combineLatest({
      categoryLabels: categoryLabels$,
      transitionDuration: transitionDuration$
    }).pipe(
      debounceTime(0)
    ).subscribe(data => {
      const transition = calctransitionItem(data.categoryLabels.length, data.transitionDuration)
      subscriber.next(transition)
    })
  }).pipe(
    takeUntil(destroy$),
    distinctUntilChanged()
  )

  combineLatest({
    defsSelection: defsSelection$,
    gridAxesSize: gridAxesSize$,
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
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
    visibleComputedAxesData: visibleComputedAxesData$,
    // barData$: barData$,
    zeroYArr: zeroYArr$,
    categoryLabels: categoryLabels$,
    barScale: groupLayout$.pipe(map(layout => layout.offset)),
    params: baseBarParams$,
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
        visibleComputedAxesData: data.params.groupLayout ? data.visibleComputedAxesData.map(rows => rows.filter(d => d.value != null)) : data.visibleComputedAxesData,
        zeroYArr: data.zeroYArr,
        zeroHeight: data.params.groupLayout ? 0 : 1,
        barScale: data.barScale,
        styles: data.styles,
        barWidth: data.barWidth,
        transformedBarRadius: data.transformedBarRadius,
        delayGroup: data.delayGroup,
        transitionItem: data.transitionItem,
        isSeriesSeprate: data.isSeriesSeprate
      })
    })
  )

  combineLatest({
    barSelection: barSelection$,
    computedData: computedData$,
    highlightTarget: highlightTarget$,
    SeriesDataMap: SeriesDataMap$,
    CategoryDataMap: CategoryDataMap$,
  }).pipe(
    takeUntil(destroy$),
    switchMap(async (d) => d),
  ).subscribe(data => {
    data.barSelection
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
          event,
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
          event,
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
          event,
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
          event,
        })
      })
  })

  
  combineLatest({
    barSelection: barSelection$,
    highlight: gridHighlight$.pipe(
      map(data => data.map(d => d.id))
    ),
    styles: styles$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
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