import { createSegmentHighlight } from '../../../baseLayers/segmentHighlight'
import { hasHighlightMember } from '../../../../../../shared/highlight'
import { createProjectionDuration } from '../../../utils/projectionDuration'
import * as d3 from 'd3'
import {
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  map,
  Subject,
  takeUntil
} from 'rxjs'
import { defineLayer, validateObject } from '@orbcharts/core'
import type {
  RankPlotExtendContext,
  RankPlotPluginParams,
  RankPlotRankLineParams,
  RankLineCurve
} from '../types'
import { DEFAULT_RANK_PLOT_RANK_LINE_PARAMS } from '../defaults'
import { LAYER_INDEX_OF_GRAPHIC_GROUND } from '../../../const/layerIndex'
import { createClassName, createUniID } from '../../../utils/orbchartsUtils'
import { getD3TransitionEase } from '../../../utils/d3Utils'
import {
  computeRankLineSeries,
  createRankLineGenerator,
  findNearestRankLinePoint
} from '../rankedLayout'
import type { RankLinePoint, RankLineSeriesDatum } from '../rankedLayout'
import { createRankLineCanvas } from './RankLineCanvas'

const pluginName = 'RankPlot'
const layerName = 'RankLine'

const RANK_LINE_CURVES: RankLineCurve[] = [
  'curveBumpX',
  'curveLinear',
  'curveMonotoneX',
  'curveCatmullRom',
  'curveBasis',
  'curveNatural',
  'curveStep',
  'curveStepAfter',
  'curveStepBefore'
]

export const RankLine = defineLayer<RankPlotExtendContext, RankPlotPluginParams, RankPlotRankLineParams>({
  name: layerName,
  defaultParams: DEFAULT_RANK_PLOT_RANK_LINE_PARAMS,
  // 繪製於 RankBubble（LAYER_INDEX_OF_GRAPHIC）下方，確保泡泡疊在連線之上
  layerIndex: LAYER_INDEX_OF_GRAPHIC_GROUND,
  initShow: false,
  validator: (params) => {
    const result = validateObject(params, {
      lineCurve: {
        toBe: RANK_LINE_CURVES.map(c => `"${c}"`).join(' | '),
        test: (value: any) => RANK_LINE_CURVES.includes(value)
      },
      lineWidth: {
        toBe: 'number >= 0',
        test: (value: any) => typeof value === 'number' && value >= 0
      },
      opacity: {
        toBe: 'number (0 ~ 1)',
        test: (value: any) => typeof value === 'number' && value >= 0 && value <= 1
      },
      showZeroValue: {
        toBeTypes: ['boolean']
      }
    })
    return result
  },
  setup: {
    svg: ({ svgG, pluginParams$, layerParams$, context }) => {
      const destroy$ = new Subject<void>()

      const clipPathID = createUniID(pluginName, layerName, 'clipPath-box')
      const containerClassName = createClassName(pluginName, layerName, 'container')
      const seriesGClassName = createClassName(pluginName, layerName, 'series-g')
      const pathClassName = createClassName(pluginName, layerName, 'path')

      const selection = d3.select(svgG)

      context.layout$
        .pipe(takeUntil(destroy$))
        .subscribe(layout => {
          selection.attr('transform', `translate(${layout.left}, ${layout.top})`)
        })

      const defsSelection = selection
        .selectAll<SVGDefsElement, string>('defs')
        .data([clipPathID])
        .join('defs')

      const containerG = selection
        .selectAll<SVGGElement, null>(`g.${containerClassName}`)
        .data([null])
        .join('g')
        .classed(containerClassName, true)
        .attr('clip-path', `url(#${clipPathID})`)

      context.gridContainerPosition$
        .pipe(takeUntil(destroy$))
        .subscribe(positions => {
          const pos = positions[0]
          if (pos) {
            containerG.attr('transform', `translate(${pos.translate[0]}, ${pos.translate[1]})`)
          }
        })

      context.containerSize$
        .pipe(takeUntil(destroy$))
        .subscribe(size => {
          defsSelection
            .selectAll<SVGClipPathElement, { id: string, width: number, height: number }>('clipPath')
            .data([{ id: clipPathID, width: size.width, height: size.height }])
            .join('clipPath')
            .attr('id', d => d.id)
            .selectAll<SVGRectElement, { id: string, width: number, height: number }>('rect')
            .data(d => [d])
            .join('rect')
            .attr('x', 0)
            .attr('y', 0)
            .attr('width', d => d.width)
            .attr('height', d => d.height)
        })

      const rendered$ = new Subject<RankLineSeriesDatum[]>()
      let params = DEFAULT_RANK_PLOT_RANK_LINE_PARAMS
      const motion = createSegmentHighlight(() => {
        containerG.selectAll<SVGPathElement, RankLinePoint[]>(`path.${pathClassName}`)
          .style('opacity', seg => motion.opacity(seg, params.opacity, params.opacity > 0 ? 1 : 0))
          .attr('stroke-width', seg => motion.width(seg, params.lineWidth))
      })

      const styles$ = pluginParams$.pipe(map(p => p.styles))

      const projectionDuration = createProjectionDuration()
      combineLatest({
        rankedSeriesData: context.graphicRankedSeriesData$,
        rankMode: context.rankMode$,
        categoryRankMap: context.categoryRankMap$,
        rankedScaleList: context.rankedScaleList$,
        rankedItemHeight: context.rankedItemHeight$,
        ordinalScale: context.ordinalScale$,
        layerParams: layerParams$,
        styles: styles$,
        transitionEase: styles$.pipe(map(d => d.transitionEase), distinctUntilChanged())
      }).pipe(
        takeUntil(destroy$),
        debounceTime(0)
      ).subscribe(data => {
        params = data.layerParams
        const seriesList = computeRankLineSeries({
          rankedSeriesData: data.rankedSeriesData,
          rankMode: data.rankMode,
          categoryRankMap: data.categoryRankMap,
          rankingScale: data.rankedScaleList[0],
          rankingItemHeight: data.rankedItemHeight,
          ordinalScale: data.ordinalScale,
          showZeroValue: data.layerParams.showZeroValue
        })
        const lineGen = createRankLineGenerator(data.layerParams.lineCurve)
        const duration = projectionDuration(data.styles, [...data.ordinalScale.domain(), ...data.ordinalScale.range()])
        const ease = getD3TransitionEase(data.transitionEase)

        const seriesGroups = containerG
          .selectAll<SVGGElement, RankLineSeriesDatum>(`g.${seriesGClassName}`)
          .data(seriesList, d => d.series)
          .join(
            enter => enter
              .append('g')
              .classed(seriesGClassName, true),
            update => update,
            exit => exit.remove()
          )

        seriesGroups.each(function (seriesDatum) {
          const validSegments = seriesDatum.segments.filter(seg => seg.length >= 2)
          const paths = d3.select(this)
            .selectAll<SVGPathElement, RankLinePoint[]>(`path.${pathClassName}`)
            .data(validSegments, (seg, idx) => `${seriesDatum.series}-${idx}`)
            .join(
              enter => enter
                .append('path')
                .classed(pathClassName, true)
                .attr('fill', 'none')
                .attr('stroke-linecap', 'round')
                .attr('stroke-linejoin', 'round')
                .attr('pointer-events', 'none')
                .style('cursor', 'pointer')
                .attr('d', seg => lineGen(seg) ?? ''),
              update => update,
              exit => exit.remove()
            )
            .attr('stroke', seriesDatum.color)
            .attr('stroke-width', data.layerParams.lineWidth)

          const hits = d3.select(this).selectAll<SVGPathElement, RankLinePoint[]>('path.hit')
            .data(validSegments).join(enter => enter.append('path').attr('class', 'hit')
              .attr('d', seg => lineGen(seg) ?? ''))
            .attr('stroke', 'transparent').attr('fill', 'none').style('cursor', 'pointer')
            .attr('stroke-linecap', 'round').attr('stroke-linejoin', 'round')
            .attr('stroke-width', Math.max(data.layerParams.lineWidth, 6))
          for (const lines of [paths, hits]) {
            if (duration > 0) lines.transition().duration(duration).ease(ease).attr('d', seg => lineGen(seg) ?? '')
            else lines.attr('d', seg => lineGen(seg) ?? '')
          }

          const emitPointer = (eventName: 'mouseover' | 'mousemove' | 'mouseout' | 'click', event: MouseEvent, seg: RankLinePoint[]) => {
            const containerNode = containerG.node()
            const [localX] = containerNode ? d3.pointer(event, containerNode) : [0]
            const nearest = findNearestRankLinePoint(seg, localX)
            if (!nearest) return
            context.eventTrigger$.next({
              eventName,
              pluginName,
              layerName,
              target: nearest.datum,
              event
            })
          }

          hits
            .on('mouseover', (event: MouseEvent, seg) => emitPointer('mouseover', event, seg))
            .on('mousemove', (event: MouseEvent, seg) => emitPointer('mousemove', event, seg))
            .on('mouseout', (event: MouseEvent, seg) => emitPointer('mouseout', event, seg))
            .on('click', (event: MouseEvent, seg) => emitPointer('click', event, seg))
        })

        rendered$.next(seriesList)
      })

      combineLatest([rendered$, context.gridHighlightState$, styles$]).pipe(takeUntil(destroy$))
        .subscribe(([series, state, styles]) => {
          containerG.selectAll<SVGGElement, RankLineSeriesDatum>(`g.${seriesGClassName}`)
            .data(series, s => s.series).order()
            .filter(s => s.segments.some(seg => hasHighlightMember(seg, state.ids))).raise()
          motion.update(series.flatMap(s => s.segments), state, styles)
        })

      return () => {
        motion.stop()
        destroy$.next()
        destroy$.complete()
      }
    },
    canvas: ({ canvas, pluginParams$, layerParams$, context }) => {
      return createRankLineCanvas({
        canvas,
        pluginName,
        layerName,
        size$: context.size$,
        layout$: context.layout$,
        containerPosition$: context.gridContainerPosition$,
        containerSize$: context.containerSize$,
        rankedSeriesData$: context.graphicRankedSeriesData$,
        rankMode$: context.rankMode$,
        categoryRankMap$: context.categoryRankMap$,
        rankedScaleList$: context.rankedScaleList$,
        rankedItemHeight$: context.rankedItemHeight$,
        ordinalScale$: context.ordinalScale$,
        layerParams$,
        styles$: pluginParams$.pipe(map(params => params.styles)),
        gridHighlightState$: context.gridHighlightState$,
        eventTrigger$: context.eventTrigger$
      })
    }
  }
})
