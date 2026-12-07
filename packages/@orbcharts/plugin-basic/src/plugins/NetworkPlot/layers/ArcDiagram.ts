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
  NetworkPlotArcDiagramParams
} from '../types'
import { DEFAULT_NETWORK_PLOT_ARC_DIAGRAM_PARAMS } from '../defaults'
import { getDatumColor, createClassName } from '../../../utils/orbchartsUtils'
import { getD3TransitionEase } from '../../../utils/d3Utils'
import type { ComputedDatumGraphEdge } from '../../../types/ComputedData'
import type { GraphicStyles } from '../../../types/PluginParams'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import {
  computeArcDiagramLayout,
  type ArcDiagramNodeDatum,
  type ArcDiagramEdgeDatum
} from '../networkLayout'
import { createArcDiagramCanvas } from './ArcDiagramCanvas'

const pluginName = 'NetworkPlot'
const layerName = 'ArcDiagram'

const arcsGClassName = createClassName(pluginName, layerName, 'arcs')
const nodesGClassName = createClassName(pluginName, layerName, 'nodes')
const labelsGClassName = createClassName(pluginName, layerName, 'labels')
const arcClassName = createClassName(pluginName, layerName, 'arc')
const nodeClassName = createClassName(pluginName, layerName, 'node')
const labelClassName = createClassName(pluginName, layerName, 'label')

export const HORIZONTAL_LABEL_ROTATION_DEG = 40
export const HORIZONTAL_LABEL_ROTATION_RAD = (HORIZONTAL_LABEL_ROTATION_DEG * Math.PI) / 180

export function makeArcDiagramPath (
  edge: ArcDiagramEdgeDatum,
  direction: NetworkPlotArcDiagramParams['direction'],
  baseline: number
): string {
  if (direction === 'vertical') {
    const y1 = Math.min(edge.source.y, edge.target.y)
    const y2 = Math.max(edge.source.y, edge.target.y)
    return `M ${baseline},${y1} A ${edge.rx},${edge.ry} 0 0,1 ${baseline},${y2}`
  }
  const x1 = Math.min(edge.source.x, edge.target.x)
  const x2 = Math.max(edge.source.x, edge.target.x)
  return `M ${x1},${baseline} A ${edge.rx},${edge.ry} 0 0,1 ${x2},${baseline}`
}

export function createArcEdgeEventTarget (edge: ArcDiagramEdgeDatum): ComputedDatumGraphEdge {
  const displayName = edge.datum.name && edge.datum.name !== edge.datum.id
    ? edge.datum.name
    : `${edge.source.datum.name} → ${edge.target.datum.name}`
  return {
    ...edge.datum,
    name: displayName,
    color: edge.source.datum.color
  }
}

function highlightArcDiagram ({
  nodeSelection,
  arcSelection,
  labelSelection,
  edges,
  highlightNodeIds,
  highlightEdgeIds,
  arcOpacity,
  styles
}: {
  nodeSelection: d3.Selection<SVGCircleElement, ArcDiagramNodeDatum, any, any>
  arcSelection: d3.Selection<SVGPathElement, ArcDiagramEdgeDatum, any, any>
  labelSelection: d3.Selection<SVGTextElement, ArcDiagramNodeDatum, any, any>
  edges: ArcDiagramEdgeDatum[]
  highlightNodeIds: string[]
  highlightEdgeIds: string[]
  arcOpacity: number
  styles: GraphicStyles
}) {
  nodeSelection.interrupt('highlight')
  arcSelection.interrupt('highlight')
  labelSelection.interrupt('highlight')

  const hasNodeHl = highlightNodeIds.length > 0
  const hasEdgeHl = highlightEdgeIds.length > 0

  if (!hasNodeHl && !hasEdgeHl) {
    nodeSelection.transition('highlight').duration(styles.highlightLeaveDuration).style('opacity', 1)
    arcSelection.transition('highlight').duration(styles.highlightLeaveDuration).style('opacity', arcOpacity)
    labelSelection.transition('highlight').duration(styles.highlightLeaveDuration).style('opacity', 1)
    return
  }

  const nodeIdSet = new Set(highlightNodeIds)
  const edgeIdSet = new Set(highlightEdgeIds)
  const activeNodeIds = new Set<string>(highlightNodeIds)

  if (hasEdgeHl) {
    for (const e of edges) {
      if (edgeIdSet.has(e.id)) {
        activeNodeIds.add(e.source.id)
        activeNodeIds.add(e.target.id)
      }
    }
  } else if (hasNodeHl) {
    for (const e of edges) {
      if (nodeIdSet.has(e.source.id) || nodeIdSet.has(e.target.id)) {
        activeNodeIds.add(e.source.id)
        activeNodeIds.add(e.target.id)
      }
    }
  }

  nodeSelection.each((d, i, nodes) => {
    d3.select(nodes[i]).transition('highlight').duration(styles.highlightEnterDuration).style('opacity', activeNodeIds.has(d.id) ? 1 : styles.unhighlightedOpacity)
  })
  labelSelection.each((d, i, nodes) => {
    d3.select(nodes[i]).transition('highlight').duration(styles.highlightEnterDuration).style('opacity', activeNodeIds.has(d.id) ? 1 : styles.unhighlightedOpacity)
  })
  arcSelection.each((d, i, nodes) => {
    const connected = hasEdgeHl
      ? edgeIdSet.has(d.id)
      : (nodeIdSet.has(d.source.id) || nodeIdSet.has(d.target.id))
    d3.select(nodes[i]).transition('highlight').duration(styles.highlightEnterDuration).style(
      'opacity',
      connected ? Math.min(1, arcOpacity + 0.4) : arcOpacity * styles.unhighlightedOpacity
    )
  })
}

export const ArcDiagram = defineLayer<NetworkPlotExtendContext, NetworkPlotPluginParams, NetworkPlotArcDiagramParams>({
  name: layerName,
  defaultParams: DEFAULT_NETWORK_PLOT_ARC_DIAGRAM_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC,
  initShow: false,
  validator: (params) => {
    return validateObject(params, {
      direction: {
        toBe: '"horizontal" | "vertical"',
        test: (value: any) => value === 'horizontal' || value === 'vertical'
      },
      sortBy: {
        toBe: '"none" | "series" | "degree" | "value"',
        test: (value: any) => value === 'none' || value === 'series' || value === 'degree' || value === 'value'
      },
      nodeRadius: { toBeTypes: ['number'] },
      nodeStrokeColorType: { toBeOption: 'ColorType' },
      nodeStrokeWidth: { toBeTypes: ['number'] },
      arcColorType: { toBeOption: 'ColorType' },
      arcWidthMin: { toBeTypes: ['number'] },
      arcWidthMax: { toBeTypes: ['number'] },
      arcOpacity: { toBeTypes: ['number'] },
      labelVisible: { toBeTypes: ['boolean'] },
      labelColorType: { toBeOption: 'ColorType' },
      labelOffset: { toBeTypes: ['number'] }
    })
  },
  setup: {
    svg: ({ svgG, pluginParams$, layerParams$, context }) => {
      const destroy$ = new Subject<void>()
      const selection = d3.select(svgG)

      const arcsG = selection.append('g').attr('class', arcsGClassName)
      const nodesG = selection.append('g').attr('class', nodesGClassName)
      const labelsG = selection.append('g').attr('class', labelsGClassName).style('pointer-events', 'none')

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
        map(({ layout, visibleComputedData, layerParams, theme, fontSizePx, styles }) => {
          const diagram = computeArcDiagramLayout({
            layout,
            visibleComputedData,
            layerParams,
            fontSizePx
          })

          const duration = styles.transitionDuration
          const ease = getD3TransitionEase(styles.transitionEase)
          const labelGap = layerParams.nodeRadius + layerParams.labelOffset

          // 1. 弧線
          const arcSelection = arcsG
            .selectAll<SVGPathElement, ArcDiagramEdgeDatum>(`path.${arcClassName}`)
            .data(diagram.edges, d => d.id)
            .join(
              enter => {
                const path = enter.append('path')
                  .attr('class', arcClassName)
                  .attr('fill', 'none')
                  .style('cursor', 'pointer')
                  .style('opacity', duration > 0 ? 0 : layerParams.arcOpacity)
                if (duration > 0) {
                  path.transition().duration(duration).ease(ease).style('opacity', layerParams.arcOpacity)
                }
                return path
              },
              update => update.style('opacity', layerParams.arcOpacity),
              exit => exit.remove()
            )
            .attr('d', d => makeArcDiagramPath(d, diagram.direction, diagram.baseline))
            .attr('stroke', d => getDatumColor({ colorType: layerParams.arcColorType, datum: d.source.datum, theme }))
            .attr('stroke-width', d => d.strokeWidth)

          // 2. 節點圓點
          const nodeSelection = nodesG
            .selectAll<SVGCircleElement, ArcDiagramNodeDatum>(`circle.${nodeClassName}`)
            .data(diagram.nodes, d => d.id)
            .join('circle')
            .attr('class', nodeClassName)
            .style('cursor', 'pointer')
            .attr('r', layerParams.nodeRadius)
            .attr('fill', d => d.datum.color)
            .attr('stroke', d => getDatumColor({ colorType: layerParams.nodeStrokeColorType, datum: d.datum, theme }))
            .attr('stroke-width', layerParams.nodeStrokeWidth)

          if (duration > 0) {
            nodeSelection
              .transition()
              .duration(duration)
              .ease(ease)
              .attr('cx', d => d.x)
              .attr('cy', d => d.y)
          } else {
            nodeSelection
              .attr('cx', d => d.x)
              .attr('cy', d => d.y)
          }

          // 3. 標籤
          const labelSelection = labelsG
            .selectAll<SVGTextElement, ArcDiagramNodeDatum>(`text.${labelClassName}`)
            .data(layerParams.labelVisible ? diagram.nodes : [], d => d.id)
            .join('text')
            .attr('class', labelClassName)
            .attr('dominant-baseline', 'central')
            .attr('font-size', theme.fontSize)
            .attr('fill', d => getDatumColor({ colorType: layerParams.labelColorType, datum: d.datum, theme }))
            .attr('text-anchor', diagram.direction === 'horizontal' ? 'start' : 'end')
            .text(d => d.datum.name)

          const labelTransform = (d: ArcDiagramNodeDatum) => diagram.direction === 'horizontal'
            ? `translate(${d.x}, ${d.y + labelGap}) rotate(${HORIZONTAL_LABEL_ROTATION_DEG})`
            : `translate(${d.x - labelGap}, ${d.y})`

          if (duration > 0) {
            labelSelection
              .transition()
              .duration(duration)
              .ease(ease)
              .attr('transform', labelTransform)
          } else {
            labelSelection.attr('transform', labelTransform)
          }

          return {
            nodeSelection,
            arcSelection,
            labelSelection,
            edges: diagram.edges,
            arcOpacity: layerParams.arcOpacity
          }
        })
      )

      rendered$.subscribe(({ nodeSelection, arcSelection }) => {
        nodeSelection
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

        arcSelection
          .on('mouseover', (event, d) => {
            event.stopPropagation()
            context.eventTrigger$.next({
              eventName: 'mouseover',
              pluginName,
              layerName,
              target: createArcEdgeEventTarget(d) as any,
              event
            })
          })
          .on('mousemove', (event, d) => {
            event.stopPropagation()
            context.eventTrigger$.next({
              eventName: 'mousemove',
              pluginName,
              layerName,
              target: createArcEdgeEventTarget(d) as any,
              event
            })
          })
          .on('mouseout', (event, d) => {
            event.stopPropagation()
            context.eventTrigger$.next({
              eventName: 'mouseout',
              pluginName,
              layerName,
              target: createArcEdgeEventTarget(d) as any,
              event
            })
          })
          .on('click', (event, d) => {
            event.stopPropagation()
            context.eventTrigger$.next({
              eventName: 'click',
              pluginName,
              layerName,
              target: createArcEdgeEventTarget(d) as any,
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
        highlightArcDiagram({
          nodeSelection: data.rendered.nodeSelection,
          arcSelection: data.rendered.arcSelection,
          labelSelection: data.rendered.labelSelection,
          edges: data.rendered.edges,
          highlightNodeIds: data.highlightNodes,
          highlightEdgeIds: data.highlightEdges,
          arcOpacity: data.rendered.arcOpacity,
          styles: data.styles
        })
      })

      return () => {
        destroy$.next(undefined)
      }
    },
    canvas: ({ canvas, pluginParams$, layerParams$, context }) => {
      return createArcDiagramCanvas({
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
