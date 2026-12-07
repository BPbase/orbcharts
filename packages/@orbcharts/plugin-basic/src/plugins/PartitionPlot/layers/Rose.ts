import * as d3 from 'd3'
import {
  combineLatest,
  map,
  filter,
  switchMap,
  takeUntil,
  distinctUntilChanged,
  shareReplay,
  debounceTime,
  Observable,
  Subject, 
  BehaviorSubject} from 'rxjs'
import type { Theme, EventData } from '@orbcharts/core'
import type { PartitionPlotExtendContext, PartitionPlotPluginParams, PartitionPlotRoseParams } from "../types"
import type { PieDatum } from '../utils'
import { defineSVGLayer } from '@orbcharts/core'
import { validateObject } from '@orbcharts/core'
import { DEFAULT_ROSE_PARAMS } from "../defaults"
import { seriesCenterSelectionObservable } from "../../../utils/seriesObservables"
import { getDatumColor } from '../../../utils/orbchartsUtils'
import { createClassName } from '../../../utils/orbchartsUtils'
import type { ComputedDatumSeries } from '../../../types/ComputedData'
import type { ContainerPosition } from '../../../types/PluginParams'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'

type RoseDatum = PieDatum
interface RoseGeometry { startAngle: number; endAngle: number; outerRadius: number }
const pluginName = 'PartitionPlot'
const layerName = 'Rose'
const roseEndAngle = Math.PI * 2

// 各別的pie
function createEachRose (pluginName: string, context: {
  displayed: WeakMap<SVGPathElement, RoseGeometry>
  containerSelection: d3.Selection<SVGGElement, any, any, unknown>
  computedData$: Observable<ComputedDatumSeries[][]>
  // visibleComputedData$: Observable<ComputedDatumSeries[][]>
  visibleComputedSortedData$: Observable<ComputedDatumSeries[][]>
  containerVisibleComputedSortedData$: Observable<ComputedDatumSeries[]>
  SeriesDataMap$: Observable<Map<string, ComputedDatumSeries[]>>
  layerParams$: Observable<PartitionPlotRoseParams>
  pluginParams$: Observable<PartitionPlotPluginParams>
  theme$: Observable<Theme>
  seriesHighlight$: Observable<ComputedDatumSeries[]>
  seriesContainerPosition$: Observable<ContainerPosition>
  eventTrigger$: Subject<EventData>
}) {
  const destroy$ = new Subject()

  const pathClassName = createClassName(pluginName, layerName, 'path')



  const shorterSideWith$ = context.seriesContainerPosition$.pipe(
    takeUntil(destroy$),
    map(d => d.width < d.height ? d.width : d.height),
    distinctUntilChanged()
  )

  const roseData$: Observable<RoseDatum[]> = combineLatest({
    containerVisibleComputedSortedData: context.containerVisibleComputedSortedData$,
    layerParams: context.layerParams$,
  }).pipe(
    takeUntil(destroy$),
    switchMap(async (d) => d),
    map(data => {
      const eachAngle = roseEndAngle / data.containerVisibleComputedSortedData.length
      return data.containerVisibleComputedSortedData.map((d, i) => {
        return {
          id: d.id,
          data: d,
          index: i,
          value: d.value ?? 0,
          startAngle: eachAngle * i,
          endAngle: eachAngle * (i + 1),
          padAngle: data.layerParams.padAngle,
        }
      })
    })
  )

  const highlightTarget$ = context.pluginParams$.pipe(
    takeUntil(destroy$),
    map(d => d.styles.highlightTarget),
    distinctUntilChanged()
  )

  const maxValue$ = context.visibleComputedSortedData$.pipe(
    map(data => Math.max(...data.flat().map(d => d.value ?? 0))),
    distinctUntilChanged()
  )

  // context.visibleComputedSortedData$.subscribe(data => {
  //   console.log('visibleComputedSortedData$', data)
  // })

  const tweenArc$ = combineLatest({
    layerParams: context.layerParams$,
    axisWidth: shorterSideWith$,
    maxValue: maxValue$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0),
    map((data) => {
      const scale = d3.scalePow().domain([0, data.maxValue])
        .range([0, data.axisWidth * data.layerParams.outerRadius / 2])
        .exponent(data.layerParams.sizeScaleType === 'area' ? 0.5 : 1)
      const arc = d3.arc<RoseGeometry>().innerRadius(0).padRadius(d => d.outerRadius)
        .padAngle(data.layerParams.padAngle).cornerRadius(data.layerParams.cornerRadius)
      return function (this: SVGPathElement, datum: RoseDatum) {
        const target = { outerRadius: scale(datum.value), startAngle: datum.startAngle, endAngle: datum.endAngle }
        const interpolate = d3.interpolateObject(context.displayed.get(this) ?? { ...target, outerRadius: 0 }, target)
        return (t: number) => {
          const geometry = interpolate(t)
          context.displayed.set(this, geometry)
          return arc(geometry) ?? ''
        }
      }
    })
  )

  const transitionDuration$ = context.pluginParams$.pipe(
    takeUntil(destroy$),
    map(d => d.styles.transitionDuration),
    distinctUntilChanged()
  )

  // 是否在transition中
  const isTransitionMoving$ = new BehaviorSubject<boolean>(false)

  const pathSelection$ = new Observable<d3.Selection<SVGPathElement, RoseDatum, any, any>>(subscriber => {
    combineLatest({
      roseData: roseData$,
      tweenArc: tweenArc$,
      transitionDuration: transitionDuration$,
      layerParams: context.layerParams$,
      pluginParams: context.pluginParams$,
      theme: context.theme$
    }).pipe(
      takeUntil(destroy$),
      debounceTime(0)
    ).subscribe(data => {
      isTransitionMoving$.next(true)

      const pathSelection: d3.Selection<SVGPathElement, RoseDatum, any, any> = context.containerSelection
        .selectAll<SVGPathElement, RoseDatum>('path')
        .data(data.roseData, d => d.id)
        .join('path')
        .classed(pathClassName, true)
        .style('cursor', 'pointer')
        .attr('fill', (d, i) => d.data.color)
        .attr('stroke', (d, i) => getDatumColor({
          datum: d.data,
          colorType: data.layerParams.strokeColorType,
          theme: data.theme
        }))
        .attr('stroke-width', data.layerParams.strokeWidth)
      pathSelection.interrupt('highlight').interrupt('graphicMove')
      pathSelection
        .transition('graphicMove')
        .duration(data.transitionDuration)
        .attrTween('d', data.tweenArc)
        .on('end', () => {
          subscriber.next(pathSelection)

          isTransitionMoving$.next(false)
        })

    })
  }).pipe(
    shareReplay(1)
  )

  combineLatest({
    pathSelection: pathSelection$,
    SeriesDataMap: context.SeriesDataMap$,
    computedData: context.computedData$,
    highlightTarget: highlightTarget$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    data.pathSelection
      .on('mouseover', (event, pieDatum) => {
        event.stopPropagation()

        context.eventTrigger$.next({
          // type: 'series',
          // eventName: 'mouseover',
          // pluginName,
          // highlightTarget: data.highlightTarget,
          // datum: pieDatum.data,
          // series: data.SeriesDataMap.get(pieDatum.data.seriesLabel)!,
          // seriesIndex: pieDatum.data.seriesIndex,
          // seriesLabel: pieDatum.data.seriesLabel,
          // event,
          // data: data.computedData
          eventName: 'mouseover',
          pluginName,
          layerName,
          target: pieDatum.data,
          event
        })
      })
      .on('mousemove', (event, pieDatum) => {
        event.stopPropagation()

        context.eventTrigger$.next({
          // type: 'series',
          // eventName: 'mousemove',
          // pluginName,
          // highlightTarget: data.highlightTarget,
          // datum: pieDatum.data,
          // series: data.SeriesDataMap.get(pieDatum.data.seriesLabel)!,
          // seriesIndex: pieDatum.data.seriesIndex,
          // seriesLabel: pieDatum.data.seriesLabel,
          // event,
          // data: data.computedData,
          eventName: 'mousemove',
          pluginName,
          layerName,
          target: pieDatum.data,
          event
        })
      })
      .on('mouseout', (event, pieDatum) => {
        event.stopPropagation()

        context.eventTrigger$.next({
          // type: 'series',
          // eventName: 'mouseout',
          // pluginName,
          // highlightTarget: data.highlightTarget,
          // datum: pieDatum.data,
          // series: data.SeriesDataMap.get(pieDatum.data.seriesLabel)!,
          // seriesIndex: pieDatum.data.seriesIndex,
          // seriesLabel: pieDatum.data.seriesLabel,
          // event,
          // data: data.computedData,
          eventName: 'mouseout',
          pluginName,
          layerName,
          target: pieDatum.data,
          event
        })
      })
      .on('click', (event, pieDatum) => {
        event.stopPropagation()

        context.eventTrigger$.next({
          // type: 'series',
          // eventName: 'click',
          // pluginName,
          // highlightTarget: data.highlightTarget,
          // datum: pieDatum.data,
          // series: data.SeriesDataMap.get(pieDatum.data.seriesLabel)!,
          // seriesIndex: pieDatum.data.seriesIndex,
          // seriesLabel: pieDatum.data.seriesLabel,
          // event,
          // data: data.computedData,
          eventName: 'click',
          pluginName,
          layerName,
          target: pieDatum.data,
          event
        })
      })
  })

  combineLatest({
    pathSelection: pathSelection$,
    highlight: context.seriesHighlight$.pipe(
      map(data => data.map(d => d.id))
    ),
    layerParams: context.layerParams$,
    pluginParams: context.pluginParams$,
    // arc: arc$,
    tweenArc: tweenArc$,
    isTransitionMoving: isTransitionMoving$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0),
    filter(d => !d.isTransitionMoving) // 避免資料變更時的動畫和highlight的動畫重覆執行
  ).subscribe(data => {
    const ids = new Set(data.highlight)
    data.pathSelection.each(function (datum) {
      const active = ids.has(datum.id)
      const offset = active ? data.layerParams.angleIncreaseWhileHighlight : 0
      d3.select(this).interrupt('highlight')
        .transition('highlight').duration(ids.size ? data.pluginParams.styles.highlightEnterDuration : data.pluginParams.styles.highlightLeaveDuration)
        .style('opacity', !ids.size || active ? 1 : data.pluginParams.styles.unhighlightedOpacity).ease(active ? d3.easeElastic : d3.easeCubic)
        .attrTween('d', () => data.tweenArc.call(this, {
          ...datum, startAngle: datum.startAngle - offset, endAngle: datum.endAngle + offset
        }))
    })
  })


  

  return () => {
    destroy$.next(undefined)
    context.containerSelection.selectAll('path').interrupt('graphicMove').interrupt('highlight')
  }
}

export const Rose = defineSVGLayer<PartitionPlotExtendContext, PartitionPlotPluginParams, PartitionPlotRoseParams>({
  name: layerName,
  defaultParams: DEFAULT_ROSE_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC,
  initShow: false,
  reuseSetupOnParamsChange: true,
  validator: (params) => {
    const result = validateObject(params, {
      outerRadius: {
        toBeTypes: ['number'],
      },
      padAngle: {
        toBeTypes: ['number'],
      },
      strokeColorType: {
        toBeOption: 'ColorType'
      },
      strokeWidth: {
        toBeTypes: ['number']
      },
      cornerRadius: {
        toBeTypes: ['number']
      },
      sizeScaleType: {
        toBe: '"area" | "radius"',
        test: (value: any) => value === 'area' || value === 'radius'
      },
      angleIncreaseWhileHighlight: {
        toBeTypes: ['number']
      }
    })
    return result
  },
  setup: ({ svgG, pluginParams$, layerParams$, context }) => {

    const destroy$ = new Subject()

    context.layout$
      .pipe(
        takeUntil(destroy$)
      )
      .subscribe(layout => {
        d3.select(svgG)
          .attr('transform', `translate(${layout.left}, ${layout.top})`)
      })

    const { seriesCenterSelection$ } = seriesCenterSelectionObservable({
      selection: d3.select(svgG),
      pluginName,
      layerName,
      visibleComputedSortedData$: context.visibleComputedSortedData$,
      seriesContainerPosition$: context.seriesContainerPosition$
    })

    const displayed = new WeakMap<SVGPathElement, RoseGeometry>()
    const unsubscribeFnArr: (() => void)[] = []

    seriesCenterSelection$
      .pipe(
        takeUntil(destroy$)
      )
      .subscribe(seriesCenterSelection => {
        // 每次重新計算時，清除之前的訂閱
        unsubscribeFnArr.splice(0).forEach(fn => fn())

        seriesCenterSelection.each((d, containerIndex, g) => { 
          const containerSelection = d3.select(g[containerIndex])

          const containerVisibleComputedSortedData$ = context.visibleComputedSortedData$.pipe(
            takeUntil(destroy$),
            map(data => JSON.parse(JSON.stringify(data[containerIndex] ?? data[0])))
          )

          const containerPosition$ = context.seriesContainerPosition$.pipe(
            takeUntil(destroy$),
            map(data => JSON.parse(JSON.stringify(data[containerIndex] ?? data[0])))
          )

          unsubscribeFnArr[containerIndex] = createEachRose(pluginName, {
            displayed,
            containerSelection,
            computedData$: context.computedData$,
            // visibleComputedData$: context.visibleComputedData$,
            visibleComputedSortedData$: context.visibleComputedSortedData$,
            containerVisibleComputedSortedData$: containerVisibleComputedSortedData$,
            SeriesDataMap$: context.SeriesDataMap$,
            layerParams$: layerParams$,
            pluginParams$: pluginParams$,
            theme$: context.theme$,
            seriesHighlight$: context.seriesHighlight$,
            seriesContainerPosition$: containerPosition$,
            eventTrigger$: context.eventTrigger$,
          })

        })
      })

    return () => {
      destroy$.next(undefined)
      unsubscribeFnArr.splice(0).forEach(fn => fn())
    }
  }
})