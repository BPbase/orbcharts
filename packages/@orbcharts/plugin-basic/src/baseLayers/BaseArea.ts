import type { HighlightSelection } from '../types/PluginParams'
import { bindSegmentSvg, type SegmentGroup } from './seriesSegmentSvg'
import type { AreaCurve } from '../utils/d3Registry'
import * as d3 from 'd3'
import { getD3Curve } from '../utils/d3Registry'
import {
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
import type { TransformData, Layout, ComputedData, ComputedDatumGrid, ContainerPositionScaled, GraphicStyles } from '../types'
import type { ComputedLayoutDatumGrid, ComputedAxesDataGrid, GridPlotPluginParams } from '../plugins/GridPlot/types'
import { getD3TransitionEase } from '../utils/d3Utils'
import { createClassName, createUniID } from '../utils/orbchartsUtils'
import { gridCategoryPositionFnObservable, gridSelectionsObservable, gridSeriesPointerEnabledObservable } from '../utils/gridObservables'

export interface BaseAreaParams {
    lineCurve: AreaCurve;
    linearGradientOpacity: [number, number];
}

interface BaseAreaContext {
  selection: d3.Selection<any, unknown, any, unknown>
  pluginName: string
  layerName: string
  computedData$: Observable<ComputedData<'grid'>>
  // computedAxesData$: Observable<ComputedAxesDataGrid>
  // visibleComputedData$: Observable<ComputedDatumGrid[][]>
  visibleComputedAxesData$: Observable<ComputedAxesDataGrid>
  seriesLabels$: Observable<string[]>
  CategoryDataMap$: Observable<Map<string, ComputedDatumGrid[]>>
  pluginParams$: Observable<GridPlotPluginParams>
  baseAreaParams$: Observable<BaseAreaParams>
  styles$: Observable<GraphicStyles>
  gridAxesTransform$: Observable<TransformData>
  gridGraphicTransform$: Observable<TransformData>
  gridAxesSize$: Observable<{
    width: number;
    height: number;
  }>
  gridHighlightState$: Observable<HighlightSelection>
  gridContainerPosition$: Observable<ContainerPositionScaled[]>
  allContainerPosition$: Observable<ContainerPositionScaled[]>
  layout$: Observable<Layout>
  eventTrigger$: Subject<EventData<'grid'>>
  // 面積下緣的座標（StackedArea 為堆疊的起點）；未提供時為數值軸的起點
  getAreaStartY?: (d: ComputedLayoutDatumGrid) => number
}

type ClipPathDatum = {
  id: string;
  // x: number;
  // y: number;
  width: number;
  height: number;
}

// const pluginName = 'Lines'
// const pathClassName = createClassName(pluginName, 'path')


// getAreaStartY：面積下緣的座標（例如堆疊面積的起點）；未提供時為數值軸的起點
export function createAreaPath (lineCurve: AreaCurve = 'curveLinear', valueAxisStart: number, getAreaStartY?: (d: ComputedLayoutDatumGrid) => number): d3.Line<ComputedLayoutDatumGrid> {
  return d3.area<ComputedLayoutDatumGrid>()
    .x((d) => d.axisX)
    .y0(d => getAreaStartY ? getAreaStartY(d) : valueAxisStart)
    .y1((d) => d.axisY)
    .curve(getD3Curve(lineCurve))

}

// 依無值的資料分段
export function makeSegmentData (data: ComputedLayoutDatumGrid[]): ComputedLayoutDatumGrid[][] {
  let segmentData: ComputedLayoutDatumGrid[][] = [[]]

  let currentIndex = 0
  for (let i in data) {
    if (data[i].visible == false || data[i].value === undefined || data[i].value === null) {
      // 換下一段的 index
      if (segmentData[currentIndex].length) {
        currentIndex ++
        segmentData[currentIndex] = []
      }
      continue
    }
    segmentData[currentIndex].push(data[i])
  }

  return segmentData
}


function renderClipPath ({ defsSelection, clipPathData, transitionDuration, transitionEase }: {
  defsSelection: d3.Selection<SVGDefsElement, any, any, any>
  clipPathData: ClipPathDatum[]
  transitionDuration: number
  transitionEase: string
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
            const enterSelection = enter
              .append('rect')
            enterSelection
              .transition()
              .duration(transitionDuration)
              .ease(getD3TransitionEase(transitionEase))
              // .delay(100) // @Q@ 不知為何如果沒加 delay位置會有點跑掉
              .tween('tween', (_d, _i, _g) => {
                return (t) => {
                  const transitionWidth = _d.width * t

                  enterSelection
                    .attr('x', 0)
                    .attr('y', 0)
                    .attr('width', _d => transitionWidth)
                    .attr('height', _d => _d.height)
                }
              })
            return enterSelection
          },
          update => {
            return update
              .attr('x', 0)
              .attr('y', 0)
              .attr('width', _d => _d.width)
              .attr('height', _d => _d.height)
          },
          exit => exit.remove()
        )
    })

}

export const createBaseArea: BaseLayerFn<BaseAreaContext> = ({
  selection,
  pluginName,
  layerName,
  computedData$,
  visibleComputedAxesData$,
  seriesLabels$,
  CategoryDataMap$,
  pluginParams$,
  baseAreaParams$,
  styles$,
  gridAxesTransform$,
  gridGraphicTransform$,
  gridAxesSize$,
  gridHighlightState$,
  gridContainerPosition$,
  allContainerPosition$,
  layout$,
  eventTrigger$,
  getAreaStartY
}) => {

  const destroy$ = new Subject()

  const clipPathID = createUniID(pluginName, layerName, 'clipPath-box')
  const pathClassName = createClassName(pluginName, layerName, 'path')

  const { 
    defsSelection$,
    graphicGSelection$
  } = gridSelectionsObservable({
    destroy$,
    styles$,
    selection,
    pluginName,
    layerName,
    clipPathID,
    seriesLabels$,
    gridContainerPosition$,
    gridAxesTransform$,
    gridGraphicTransform$
  })

  // valueAxis 的起始座標
  const valueAxisStart$: Observable<number> = gridGraphicTransform$.pipe(
    takeUntil(destroy$),
    map(data => {
      // 抵消掉外層的變型
      return - data.translate[1] / data.scale[1]
    })
  )

  const areaPath$: Observable<d3.Line<ComputedLayoutDatumGrid>> = new Observable(subscriber => {
    const paramsSubscription = combineLatest({
      baseAreaParams: baseAreaParams$,
      valueAxisStart: valueAxisStart$
    }).pipe(
      takeUntil(destroy$)
    )
    .subscribe(d => {
      const areaPath = createAreaPath(d.baseAreaParams.lineCurve, d.valueAxisStart, getAreaStartY)
      subscriber.next(areaPath)
    })
    return () => {
      paramsSubscription.unsubscribe()
    }
  })

  const transitionDuration$ = styles$
    .pipe(
      map(d => d.transitionDuration),
      distinctUntilChanged()
    )

  const transitionEase$ = styles$
    .pipe(
      map(d => d.transitionEase),
      distinctUntilChanged()
    )

  combineLatest({
    defsSelection: defsSelection$,
    seriesLabels: seriesLabels$,
    axisSize: gridAxesSize$,
    transitionDuration: transitionDuration$,
    transitionEase: transitionEase$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async (d) => d),
  ).subscribe(data => {
    // 外層的遮罩
    const clipPathBox = [{
      id: clipPathID,
      width: data.axisSize.width,
      height: data.axisSize.height
    }]
    // 各別線條的遮罩（各別動畫）
    const clipPathData = clipPathBox.concat(
      data.seriesLabels.map(d => {
        return {
          id: `orbcharts__clipPath_${d}`,
          width: data.axisSize.width,
          height: data.axisSize.height
        }
      })
    )
    renderClipPath({
      defsSelection: data.defsSelection,
      clipPathData,
      transitionDuration: data.transitionDuration,
      transitionEase: data.transitionEase
    })
  })

  const groups$ = combineLatest({
    graphic: graphicGSelection$,
    visible: visibleComputedAxesData$,
    path: areaPath$,
    params: baseAreaParams$
  }).pipe(
    map(({ graphic, visible, path, params }) => {
      const groups: SegmentGroup[] = []
      graphic.each((_, i, nodes) => {
        const root = d3.select(nodes[i])
        const segments = makeSegmentData(visible[i] ?? []).filter(s => s.length)
        const paths = root.selectAll<SVGPathElement, ComputedLayoutDatumGrid[]>(`path.${pathClassName}`)
          .data(segments, s => s[0].id).join('path').classed(pathClassName, true)
          .attr('d', s => path(s))
          .attr('fill', (_, j) => `url(#${clipPathID}-gradient-${i}-${j})`)
          .style('cursor', 'pointer')
        const gradients = root.selectAll<SVGLinearGradientElement, ComputedLayoutDatumGrid[]>('linearGradient')
          .data(segments, s => s[0].id).join('linearGradient')
          .attr('id', (_, j) => `${clipPathID}-gradient-${i}-${j}`)
          .attr('x1', '0%').attr('x2', '0%').attr('y1', '100%').attr('y2', '0%')
        groups.push({ hits: paths, paint: highlight => {
          gradients.each((segment, j, elements) => {
            d3.select(elements[j]).selectAll('stop')
              .data(highlight.stops(segment, params.linearGradientOpacity)).join('stop')
              .attr('offset', d => d.offset).attr('stop-color', segment[0].color).attr('stop-opacity', d => d.alpha)
          })
        } })
      })
      return groups
    })
  )

  const stop = bindSegmentSvg({
    pluginName, layerName, groups$, gridHighlightState$, styles$, eventTrigger$, destroy$, CategoryDataMap$,
    pointerEnabled$: gridSeriesPointerEnabledObservable(pluginParams$, computedData$),
    position$: gridCategoryPositionFnObservable({
      pluginParams$, gridAxesSize$, computedData$, gridContainerPosition$: allContainerPosition$, layout$
    })
  })
  return () => {
    destroy$.next(undefined)
    stop()
  }
}
