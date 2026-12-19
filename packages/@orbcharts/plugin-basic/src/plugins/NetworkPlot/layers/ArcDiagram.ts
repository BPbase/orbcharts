import * as d3 from 'd3'
import {
  combineLatest,
  map,
  debounceTime,
  takeUntil,
  shareReplay,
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
import { highlightOpacity } from '../../../utils/highlightOpacity'
import { nodeOpacity, edgeOpacity } from '../networkHighlight'
import { highlightPointSize } from './networkHighlightSvg'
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
        debounceTime(0),
        takeUntil(destroy$),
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
                  .style('opacity', layerParams.arcOpacity)
                if (duration > 0) {
                  path.attr('stroke-opacity', 0).attr('fill-opacity', 0)
                    .transition().duration(duration).ease(ease).attr('stroke-opacity', 1).attr('fill-opacity', 1)
                }
                return path
              },
              update => update,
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
            .style('pointer-events', 'none')
            .attr('r', layerParams.nodeRadius)
            .attr('fill', d => d.datum.color)
            .attr('stroke', d => getDatumColor({ colorType: layerParams.nodeStrokeColorType, datum: d.datum, theme }))
            .attr('stroke-width', layerParams.nodeStrokeWidth)

          // 固定命中面積，放大時不搶走相鄰弧線的事件。
          const hitSelection = nodesG
            .selectAll<SVGCircleElement, ArcDiagramNodeDatum>('circle.hit')
            .data(diagram.nodes, d => d.id)
            .join('circle')
            .attr('class', 'hit')
            .attr('fill', 'transparent')
            .attr('r', layerParams.nodeRadius)
            .attr('stroke', d => getDatumColor({ colorType: layerParams.nodeStrokeColorType, datum: d.datum, theme }) === 'none' ? 'none' : 'transparent')
            .attr('stroke-width', layerParams.nodeStrokeWidth)
            .style('cursor', 'pointer')

          for (const circles of [nodeSelection, hitSelection]) {
            if (duration > 0) {
              circles.transition().duration(duration).ease(ease).attr('cx', d => d.x).attr('cy', d => d.y)
            } else {
              circles.attr('cx', d => d.x).attr('cy', d => d.y)
            }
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
            hitSelection,
            layerParams
          }
        }),
        shareReplay({ bufferSize: 1, refCount: true })
      )

      rendered$.subscribe(({ hitSelection, arcSelection }) => {
        hitSelection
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
        state: context.graphHighlight$
      }).pipe(
        debounceTime(0),
        takeUntil(destroy$)
      ).subscribe(({ rendered, state }) => {
        const { active, styles } = state
        highlightOpacity(rendered.labelSelection, active, styles, d => nodeOpacity(state, d.id))
        const { nodeRadius, nodeStrokeWidth, arcOpacity } = rendered.layerParams
        highlightOpacity(rendered.nodeSelection, active, styles, d => nodeOpacity(state, d.id))
        highlightPointSize(rendered.nodeSelection, state, nodeRadius, nodeStrokeWidth)
        highlightOpacity(rendered.arcSelection, active, styles, d => edgeOpacity(state, d.id, arcOpacity))
      })

      return () => {
        destroy$.next(undefined)
        arcsG.remove()
        nodesG.remove()
        labelsG.remove()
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
        graphHighlight$: context.graphHighlight$,
        styles$: pluginParams$.pipe(map(p => p.styles)),
        eventTrigger$: context.eventTrigger$
      })
    }
  }
})
