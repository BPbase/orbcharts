import type { HighlightSelection } from '../types/PluginParams'
import { highlightStrokeWidth, POINT_RADIUS_INCREASE } from '../../../../shared/highlight'
import * as d3 from 'd3'
import {
  combineLatest,
  map,
  debounceTime,
  switchMap,
  takeUntil,
  Observable,
  Subject } from 'rxjs'
import type { BaseLayerFn } from '../types/BaseLayer'
import type {
  EventData,
  ColorType,
  Theme
} from '@orbcharts/core'
import type {
  ComputedData,
  ComputedDatumGrid,
  ContainerPositionScaled,
  TransformData,
  Layout,
  GraphicStyles
} from '../types'
import type { ComputedAxesDataGrid } from '../plugins/GridPlot/types'
import { getDatumColor, createClassName, createUniID } from '../utils/orbchartsUtils'
import { gridSelectionsObservable } from '../utils/gridObservables'

export interface BasePointParams {
    radius: number;
    fillColorType: ColorType;
    strokeColorType: ColorType;
    strokeWidth: number;
    onlyShowHighlighted: boolean;
}

interface BasePointContext {
  selection: d3.Selection<any, unknown, any, unknown>
  pluginName: string
  layerName: string
  computedData$: Observable<ComputedData<'grid'>>
  // computedAxesData$: Observable<ComputedAxesDataGrid>
  // visibleComputedData$: Observable<ComputedDatumGrid[][]>
  visibleComputedAxesData$: Observable<ComputedAxesDataGrid>
  seriesLabels$: Observable<string[]>
  basePointParams$: Observable<BasePointParams>
  styles$: Observable<GraphicStyles>
  theme$: Observable<Theme>
  gridAxesTransform$: Observable<TransformData>
  gridGraphicTransform$: Observable<TransformData>
  gridGraphicReverseScale$: Observable<[number, number][]>
  gridAxesSize$: Observable<{
    width: number;
    height: number;
  }>
  gridHighlightState$: Observable<HighlightSelection>
  gridContainerPosition$: Observable<ContainerPositionScaled[]>
  eventTrigger$: Subject<EventData<'grid'>>
}


type ClipPathDatum = {
  id: string;
  // x: number;
  // y: number;
  width: number;
  height: number;
}

// const pluginName = 'Point'
// const circleGClassName = createClassName(pluginName, 'circleG')
// const circleClassName = createClassName(pluginName, 'circle')

function renderPoint ({ graphicGSelection, circleGClassName, circleClassName, visibleComputedAxesData, basePointParams, styles, theme, graphicReverseScale }: {
  graphicGSelection: d3.Selection<SVGGElement, any, any, any>
  circleGClassName: string
  circleClassName: string
  visibleComputedAxesData: ComputedAxesDataGrid
  basePointParams: BasePointParams
  styles: GraphicStyles
  theme: Theme
  graphicReverseScale: [number, number][]
}) {
  const createEnterDuration = (enter: { size(): number }) => {
    const enterSize = enter.size()
    const eachDuration = styles.transitionDuration / Math.max(1, enterSize)
    return eachDuration
  }
  // enterDuration
  let enterDuration = 0

  graphicGSelection
    .each((seriesData, seriesIndex, g) => {
      d3.select(g[seriesIndex])
        .selectAll<SVGGElement, ComputedDatumGrid>('g')
        .data((visibleComputedAxesData[seriesIndex] ?? []).filter(d => d.value != null), d => d.id)
        .join(
          enter => {
            // enterDuration
            enterDuration = createEnterDuration(enter)
    
            return enter
              .append('g')
              .classed(circleGClassName, true)     
          },
          update => update,
          exit => exit.remove()
        )
        .attr('transform', d => `translate(${d.axisX}, ${d.axisY})`)
        .each((d, i, g) => {
          const circle = d3.select(g[i])
            .selectAll<SVGCircleElement, typeof d>('circle')
            .data([d])
            .join(
              enter => {
                return enter
                  .append('circle')
                  .style('cursor', 'pointer')
                  .style('vector-effect', 'non-scaling-stroke')
                  .classed(circleClassName, true)
                  .attr('opacity', 0)
                  .style('opacity', () => basePointParams.onlyShowHighlighted ? 0 : null)
                  .transition()
                  .duration(enterDuration)
                  .delay((_d, _i) => {
                    return i * enterDuration
                  })
                  .attr('opacity', 1)
              },
              update => {
                return update
                  .transition()
                  .duration(styles.transitionDuration)
                  // .attr('cx', d => d.axisX)
                  // .attr('cy', d => d.axisY)
                  .attr('opacity', 1)
              },
              exit => exit.remove()
            )
            .attr('pointer-events', 'none')
            .attr('r', basePointParams.radius)
            .attr('fill', (d, i) => getDatumColor({ datum: d, colorType: basePointParams.fillColorType, theme }))
            .attr('stroke', (d, i) => getDatumColor({ datum: d, colorType: basePointParams.strokeColorType, theme }))
            .attr('stroke-width', basePointParams.strokeWidth)
            .attr('transform', `scale(${(graphicReverseScale[seriesIndex] ?? graphicReverseScale[0])?.[0] ?? 1}, ${(graphicReverseScale[seriesIndex] ?? graphicReverseScale[0])?.[1] ?? 1})`)
          // The painted circle can grow without enlarging its hit area.
          const r = basePointParams.radius
          d3.select(g[i]).selectAll<SVGPathElement, typeof d>('path.hit').data([d]).join('path')
            .classed('hit', true).style('cursor', 'pointer')
            .attr('d', `M${r},0A${r},${r} 0 1,1 ${-r},0A${r},${r} 0 1,1 ${r},0`)
            .attr('transform', circle.attr('transform')).style('vector-effect', 'non-scaling-stroke')
            .attr('fill', circle.attr('fill') === 'none' ? 'none' : 'transparent')
            .attr('stroke', circle.attr('stroke') === 'none' ? 'none' : 'transparent')
            .attr('stroke-width', basePointParams.strokeWidth)
        })
    })

  return graphicGSelection.selectAll<SVGCircleElement, ComputedDatumGrid>(`circle.${circleClassName}`)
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
        .join('rect')
        .attr('x', 0)
        .attr('y', 0)
        .attr('width', _d => _d.width)
        .attr('height', _d => _d.height)
    })

}



export const createBasePoint: BaseLayerFn<BasePointContext> = ({
  selection,
  pluginName,
  layerName,
  computedData$,
  visibleComputedAxesData$,
  seriesLabels$,
  basePointParams$,
  styles$,
  theme$,
  gridAxesTransform$,
  gridGraphicTransform$,
  gridGraphicReverseScale$,
  gridAxesSize$,
  gridHighlightState$,
  gridContainerPosition$,
  eventTrigger$
}) => {

  const destroy$ = new Subject()

  const clipPathID = createUniID(pluginName, layerName, 'clipPath-box')
  const circleGClassName = createClassName(pluginName, layerName, 'circleG')
  const circleClassName = createClassName(pluginName, layerName, 'circle')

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

  const graphicReverseScale$: Observable<[number, number][]> = combineLatest({
    // gridGraphicTransform: gridGraphicTransform$,
    // gridContainerPosition: gridContainerPosition$,
    // gridAxesTransform: gridAxesTransform$
    computedData: computedData$,
    gridGraphicReverseScale: gridGraphicReverseScale$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async data => data),
    map(data => {
      return data.computedData.map((series, seriesIndex) => {
        return data.gridGraphicReverseScale[seriesIndex]
      })
    })
  )

  combineLatest({
    defsSelection: defsSelection$,
    gridAxesSize: gridAxesSize$,
  }).pipe(
    takeUntil(destroy$),
    switchMap(async (d) => d),
  ).subscribe(data => {
    // 外層的遮罩
    const clipPathData = [{
      id: clipPathID,
      width: data.gridAxesSize.width,
      height: data.gridAxesSize.height
    }]
    renderClipPath({
      defsSelection: data.defsSelection,
      clipPathData,
    })
  })

  const graphicSelection$ = combineLatest({
    graphicGSelection: graphicGSelection$, visibleComputedAxesData: visibleComputedAxesData$,
    graphicReverseScale: graphicReverseScale$, styles: styles$, theme: theme$, basePointParams: basePointParams$
  }).pipe(map(data => {
    const circles = renderPoint({ ...data, circleGClassName, circleClassName })
    data.graphicGSelection.selectAll<SVGPathElement, ComputedDatumGrid>('path.hit')
      .on('mouseover mousemove mouseout click', (event: MouseEvent, target) => {
        eventTrigger$.next({ pluginName, layerName, target, event,
          eventName: event.type as 'mouseover' | 'mousemove' | 'mouseout' | 'click' })
      })
    return { circles, params: data.basePointParams }
  }))

  combineLatest([graphicSelection$, gridHighlightState$, styles$]).pipe(
    debounceTime(0), takeUntil(destroy$)
  ).subscribe(([{ circles, params }, { ids, directId }, styles]) => {
    const duration = ids.size ? styles.highlightEnterDuration : styles.highlightLeaveDuration
    const opacity = (d: ComputedDatumGrid) => ids.has(d.id) ? 1
      : params.onlyShowHighlighted ? 0 : ids.size ? styles.unhighlightedOpacity : 1
    const enlarged = (d: ComputedDatumGrid) => params.radius > 0 && d.id === directId
    const radius = (d: ComputedDatumGrid) => params.radius + (enlarged(d) ? POINT_RADIUS_INCREASE : 0)
    const strokeWidth = (d: ComputedDatumGrid) => highlightStrokeWidth(params.strokeWidth,
      enlarged(d) && params.strokeColorType !== 'none' ? 1 : 0)
    circles.interrupt('highlight')
    if (duration) {
      circles.transition('highlight').duration(duration)
        .style('opacity', opacity).attr('r', radius).attr('stroke-width', strokeWidth)
    } else {
      circles.style('opacity', opacity).attr('r', radius).attr('stroke-width', strokeWidth)
    }
  })

  return () => destroy$.next(undefined)
}
