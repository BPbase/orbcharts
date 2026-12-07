import * as d3 from 'd3'
import {
  combineLatest,
  map,
  debounceTime,
  takeUntil,
  Subject
} from 'rxjs'
import { defineLayer, validateObject } from '@orbcharts/core'
import type {
  NetworkPlotPluginParams,
  NetworkPlotExtendContext,
  NetworkPlotChordParams
} from '../types'
import { DEFAULT_NETWORK_PLOT_CHORD_PARAMS } from '../defaults'
import { getDatumColor, createClassName } from '../../../utils/orbchartsUtils'
import { getD3TransitionEase } from '../../../utils/d3Utils'
import type { ComputedDatumGraphEdge } from '../../../types/ComputedData'
import type { GraphicStyles } from '../../../types/PluginParams'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import {
  computeChordLayout,
  type ChordGroupDatum,
  type ChordRibbonDatum
} from '../networkLayout'
import { createChordCanvas } from './ChordCanvas'

const pluginName = 'NetworkPlot'
const layerName = 'Chord'

const centerClassName = createClassName(pluginName, layerName, 'center')
const ribbonsGClassName = createClassName(pluginName, layerName, 'ribbons')
const groupsGClassName = createClassName(pluginName, layerName, 'groups')
const labelsGClassName = createClassName(pluginName, layerName, 'labels')
const ribbonClassName = createClassName(pluginName, layerName, 'ribbon')
const groupArcClassName = createClassName(pluginName, layerName, 'group-arc')
const labelClassName = createClassName(pluginName, layerName, 'label')

export function createChordRibbonEventTarget (ribbon: ChordRibbonDatum): ComputedDatumGraphEdge {
  const displayName = ribbon.edgeDatum?.name && ribbon.edgeDatum.name !== ribbon.edgeDatum.id
    ? ribbon.edgeDatum.name
    : `${ribbon.sourceNode.name} → ${ribbon.targetNode.name}`
  if (ribbon.edgeDatum) {
    return {
      ...ribbon.edgeDatum,
      name: displayName,
      value: ribbon.value,
      color: ribbon.sourceNode.color
    }
  }
  return {
    id: ribbon.id,
    index: 0,
    modelType: 'graph',
    name: displayName,
    data: {},
    value: ribbon.value,
    color: ribbon.sourceNode.color,
    series: ribbon.sourceNode.series,
    seriesIndex: ribbon.sourceNode.seriesIndex,
    category: '',
    categoryIndex: 0,
    source: ribbon.sourceNode.id,
    sourceIndex: ribbon.sourceNode.index,
    target: ribbon.targetNode.id,
    targetIndex: ribbon.targetNode.index,
    visible: true
  }
}

export function computeChordLabelTransform (
  group: ChordGroupDatum,
  outerRadiusPx: number,
  labelOffset: number
): { x: number, y: number, rotationRad: number, anchor: 'start' | 'end' } {
  const midAngle = (group.startAngle + group.endAngle) / 2
  const r = outerRadiusPx + labelOffset
  const x = r * Math.sin(midAngle)
  const y = -r * Math.cos(midAngle)
  const isRightSide = midAngle < Math.PI
  const rotationRad = isRightSide ? midAngle - Math.PI / 2 : midAngle + Math.PI / 2
  return {
    x,
    y,
    rotationRad,
    anchor: isRightSide ? 'start' : 'end'
  }
}

function highlightChord ({
  groupSelection,
  ribbonSelection,
  labelSelection,
  highlightNodeIds,
  highlightEdgeIds,
  ribbons,
  ribbonOpacity,
  styles
}: {
  groupSelection: d3.Selection<SVGPathElement, ChordGroupDatum, any, any>
  ribbonSelection: d3.Selection<SVGPathElement, ChordRibbonDatum, any, any>
  labelSelection: d3.Selection<SVGTextElement, ChordGroupDatum, any, any>
  highlightNodeIds: string[]
  highlightEdgeIds: string[]
  ribbons: ChordRibbonDatum[]
  ribbonOpacity: number
  styles: GraphicStyles
}) {
  groupSelection.interrupt('highlight')
  ribbonSelection.interrupt('highlight')
  labelSelection.interrupt('highlight')

  const hasNodeHighlight = highlightNodeIds.length > 0
  const hasEdgeHighlight = highlightEdgeIds.length > 0

  if (!hasNodeHighlight && !hasEdgeHighlight) {
    groupSelection.transition('highlight').duration(styles.highlightLeaveDuration).style('opacity', 1)
    ribbonSelection.transition('highlight').duration(styles.highlightLeaveDuration).style('opacity', ribbonOpacity)
    labelSelection.transition('highlight').duration(styles.highlightLeaveDuration).style('opacity', 1)
    return
  }

  const nodeIdSet = new Set(highlightNodeIds)
  const edgeIdSet = new Set(highlightEdgeIds)

  // 找出關聯的節點 id 集合
  const activeNodeIds = new Set<string>(highlightNodeIds)
  if (hasEdgeHighlight) {
    for (const r of ribbons) {
      const rEdgeId = r.edgeDatum?.id ?? r.id
      if (edgeIdSet.has(rEdgeId)) {
        activeNodeIds.add(r.sourceNode.id)
        activeNodeIds.add(r.targetNode.id)
      }
    }
  } else if (hasNodeHighlight) {
    for (const r of ribbons) {
      if (nodeIdSet.has(r.sourceNode.id) || nodeIdSet.has(r.targetNode.id)) {
        activeNodeIds.add(r.sourceNode.id)
        activeNodeIds.add(r.targetNode.id)
      }
    }
  }

  groupSelection.each((d, i, nodes) => {
    d3.select(nodes[i]).transition('highlight').duration(styles.highlightEnterDuration).style('opacity', activeNodeIds.has(d.id) ? 1 : styles.unhighlightedOpacity)
  })
  labelSelection.each((d, i, nodes) => {
    d3.select(nodes[i]).transition('highlight').duration(styles.highlightEnterDuration).style('opacity', activeNodeIds.has(d.id) ? 1 : styles.unhighlightedOpacity)
  })
  ribbonSelection.each((d, i, nodes) => {
    const rEdgeId = d.edgeDatum?.id ?? d.id
    const isConnected = hasEdgeHighlight
      ? edgeIdSet.has(rEdgeId)
      : (nodeIdSet.has(d.sourceNode.id) || nodeIdSet.has(d.targetNode.id))
    d3.select(nodes[i]).transition('highlight').duration(styles.highlightEnterDuration).style(
      'opacity',
      isConnected ? Math.min(1, ribbonOpacity + 0.25) : ribbonOpacity * styles.unhighlightedOpacity
    )
  })
}

export const Chord = defineLayer<NetworkPlotExtendContext, NetworkPlotPluginParams, NetworkPlotChordParams>({
  name: layerName,
  defaultParams: DEFAULT_NETWORK_PLOT_CHORD_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC,
  initShow: false,
  validator: (params) => {
    return validateObject(params, {
      outerRadius: { toBeTypes: ['number'] },
      innerRadius: { toBeTypes: ['number'] },
      padAngle: { toBeTypes: ['number'] },
      ribbonOpacity: { toBeTypes: ['number'] },
      strokeColorType: { toBeOption: 'ColorType' },
      strokeWidth: { toBeTypes: ['number'] },
      labelVisible: { toBeTypes: ['boolean'] },
      labelColorType: { toBeOption: 'ColorType' },
      labelOffset: { toBeTypes: ['number'] }
    })
  },
  setup: {
    svg: ({ svgG, pluginParams$, layerParams$, context }) => {
      const destroy$ = new Subject<void>()
      const selection = d3.select(svgG)

      const centerG = selection
        .selectAll<SVGGElement, number>(`g.${centerClassName}`)
        .data([0])
        .join('g')
        .attr('class', centerClassName)

      const ribbonsG = centerG.append('g').attr('class', ribbonsGClassName)
      const groupsG = centerG.append('g').attr('class', groupsGClassName)
      const labelsG = centerG.append('g').attr('class', labelsGClassName).style('pointer-events', 'none')

      context.layout$
        .pipe(takeUntil(destroy$))
        .subscribe(layout => {
          selection.attr('transform', `translate(${layout.left}, ${layout.top})`)
        })

      const rendered$ = combineLatest({
        layout: context.layout$,
        visibleComputedData: context.visibleComputedData$,
        layerParams: layerParams$,
        theme: context.theme$,
        fontSizePx: context.fontSizePx$,
        styles: pluginParams$.pipe(map(p => p.styles))
      }).pipe(
        takeUntil(destroy$),
        debounceTime(0),
        map(({ layout, visibleComputedData, layerParams, theme, styles }) => {
          const chord = computeChordLayout({
            layout,
            visibleComputedData,
            layerParams
          })

          centerG.attr('transform', `translate(${chord.cx}, ${chord.cy})`)

          const arcGen = d3.arc<ChordGroupDatum>()
            .innerRadius(chord.innerRadiusPx)
            .outerRadius(chord.outerRadiusPx)

          const ribbonGen = d3.ribbon<d3.Chord, d3.ChordSubgroup>()
            .radius(Math.max(0, chord.innerRadiusPx - 1))

          const duration = styles.transitionDuration
          const ease = getD3TransitionEase(styles.transitionEase)

          // 1. 弦帶（ribbons）
          const ribbonSelection = ribbonsG
            .selectAll<SVGPathElement, ChordRibbonDatum>(`path.${ribbonClassName}`)
            .data(chord.ribbons, d => d.id)
            .join(
              enter => {
                const path = enter.append('path')
                  .attr('class', ribbonClassName)
                  .style('cursor', 'pointer')
                  .style('opacity', duration > 0 ? 0 : layerParams.ribbonOpacity)
                if (duration > 0) {
                  path.transition().duration(duration).ease(ease).style('opacity', layerParams.ribbonOpacity)
                }
                return path
              },
              update => update.style('opacity', layerParams.ribbonOpacity),
              exit => exit.remove()
            )
            .attr('d', d => (ribbonGen(d.chord) as unknown as string) ?? '')
            .attr('fill', d => d.sourceNode.color)
            .attr('stroke', d => getDatumColor({ colorType: layerParams.strokeColorType, datum: d.sourceNode, theme }))
            .attr('stroke-width', 0.5)

          // 2. 外環弧段（groups）
          const groupSelection = groupsG
            .selectAll<SVGPathElement, ChordGroupDatum>(`path.${groupArcClassName}`)
            .data(chord.groups, d => d.id)
            .join(
              enter => {
                const path = enter.append('path')
                  .attr('class', groupArcClassName)
                  .style('cursor', 'pointer')
                  .style('opacity', duration > 0 ? 0 : 1)
                if (duration > 0) {
                  path.transition().duration(duration).ease(ease).style('opacity', 1)
                }
                return path
              },
              update => update.style('opacity', 1),
              exit => exit.remove()
            )
            .attr('d', d => arcGen(d) ?? '')
            .attr('fill', d => d.datum.color)
            .attr('stroke', d => getDatumColor({ colorType: layerParams.strokeColorType, datum: d.datum, theme }))
            .attr('stroke-width', layerParams.strokeWidth)

          // 3. 外圍標籤
          const labelSelection = labelsG
            .selectAll<SVGTextElement, ChordGroupDatum>(`text.${labelClassName}`)
            .data(layerParams.labelVisible ? chord.groups : [], d => d.id)
            .join('text')
            .attr('class', labelClassName)
            .attr('dominant-baseline', 'central')
            .attr('font-size', theme.fontSize)
            .attr('fill', d => getDatumColor({ colorType: layerParams.labelColorType, datum: d.datum, theme }))
            .each((d, i, nodes) => {
              const t = computeChordLabelTransform(d, chord.outerRadiusPx, layerParams.labelOffset)
              const deg = (t.rotationRad * 180) / Math.PI
              d3.select(nodes[i])
                .attr('text-anchor', t.anchor)
                .attr('transform', `translate(${t.x}, ${t.y}) rotate(${deg})`)
                .text(d.datum.name)
            })

          return {
            groupSelection,
            ribbonSelection,
            labelSelection,
            ribbons: chord.ribbons,
            ribbonOpacity: layerParams.ribbonOpacity
          }
        })
      )

      rendered$.subscribe(({ groupSelection, ribbonSelection }) => {
        groupSelection
          .on('mouseover', (event, d) => {
            event.stopPropagation()
            context.eventTrigger$.next({
              eventName: 'mouseover',
              pluginName,
              layerName,
              target: d.datum,
              event
            })
          })
          .on('mousemove', (event, d) => {
            event.stopPropagation()
            context.eventTrigger$.next({
              eventName: 'mousemove',
              pluginName,
              layerName,
              target: d.datum,
              event
            })
          })
          .on('mouseout', (event, d) => {
            event.stopPropagation()
            context.eventTrigger$.next({
              eventName: 'mouseout',
              pluginName,
              layerName,
              target: d.datum,
              event
            })
          })
          .on('click', (event, d) => {
            event.stopPropagation()
            context.eventTrigger$.next({
              eventName: 'click',
              pluginName,
              layerName,
              target: d.datum,
              event
            })
          })

        ribbonSelection
          .on('mouseover', (event, d) => {
            event.stopPropagation()
            context.eventTrigger$.next({
              eventName: 'mouseover',
              pluginName,
              layerName,
              target: createChordRibbonEventTarget(d) as any,
              event
            })
          })
          .on('mousemove', (event, d) => {
            event.stopPropagation()
            context.eventTrigger$.next({
              eventName: 'mousemove',
              pluginName,
              layerName,
              target: createChordRibbonEventTarget(d) as any,
              event
            })
          })
          .on('mouseout', (event, d) => {
            event.stopPropagation()
            context.eventTrigger$.next({
              eventName: 'mouseout',
              pluginName,
              layerName,
              target: createChordRibbonEventTarget(d) as any,
              event
            })
          })
          .on('click', (event, d) => {
            event.stopPropagation()
            context.eventTrigger$.next({
              eventName: 'click',
              pluginName,
              layerName,
              target: createChordRibbonEventTarget(d) as any,
              event
            })
          })
      })

      combineLatest({
        rendered: rendered$,
        highlightNodes: context.graphHighlightNodes$.pipe(map(data => data.map(d => d.id))),
        highlightEdges: context.graphHighlightEdges$.pipe(map(data => data.map(d => d.id))),
        styles: pluginParams$.pipe(map(p => p.styles))
      }).pipe(
        takeUntil(destroy$),
        debounceTime(0)
      ).subscribe(data => {
        highlightChord({
          groupSelection: data.rendered.groupSelection,
          ribbonSelection: data.rendered.ribbonSelection,
          labelSelection: data.rendered.labelSelection,
          highlightNodeIds: data.highlightNodes,
          highlightEdgeIds: data.highlightEdges,
          ribbons: data.rendered.ribbons,
          ribbonOpacity: data.rendered.ribbonOpacity,
          styles: data.styles
        })
      })

      return () => {
        destroy$.next(undefined)
      }
    },
    canvas: ({ canvas, pluginParams$, layerParams$, context }) => {
      return createChordCanvas({
        canvas,
        pluginName,
        layerName,
        size$: context.size$,
        layout$: context.layout$,
        visibleComputedData$: context.visibleComputedData$,
        layerParams$,
        theme$: context.theme$,
        fontSizePx$: context.fontSizePx$,
        graphHighlightNodes$: context.graphHighlightNodes$,
        graphHighlightEdges$: context.graphHighlightEdges$,
        styles$: pluginParams$.pipe(map(p => p.styles)),
        eventTrigger$: context.eventTrigger$
      })
    }
  }
})
