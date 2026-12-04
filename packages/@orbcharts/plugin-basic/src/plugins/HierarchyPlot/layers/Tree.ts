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
  HierarchyPlotPluginParams,
  HierarchyPlotExtendContext,
  HierarchyPlotTreeParams
} from '../types'
import { DEFAULT_HIERARCHY_PLOT_TREE_PARAMS } from '../defaults'
import { getColor, getDatumColor, createClassName } from '../../../utils/orbchartsUtils'
import { getD3TransitionEase } from '../../../utils/d3Utils'
import type { GraphicStyles } from '../../../types/PluginParams'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import {
  computeTreeLayout,
  type TreeNodeDatum,
  type TreeLinkDatum
} from '../hierarchyLayout'
import { createTreeCanvas } from './TreeCanvas'

const pluginName = 'HierarchyPlot'
const layerName = 'Tree'

const linksGClassName = createClassName(pluginName, layerName, 'links')
const nodesGClassName = createClassName(pluginName, layerName, 'nodes')
const linkClassName = createClassName(pluginName, layerName, 'link')
const nodeClassName = createClassName(pluginName, layerName, 'node')
const circleClassName = createClassName(pluginName, layerName, 'circle')
const labelClassName = createClassName(pluginName, layerName, 'label')

export function makeTreeLinkPath (
  layoutMode: HierarchyPlotTreeParams['layout'],
  link: TreeLinkDatum
): string {
  if (layoutMode === 'radial') {
    const gen = d3.linkRadial<TreeLinkDatum, TreeNodeDatum>()
      .angle(d => d.rawX)
      .radius(d => d.rawY)
    return gen(link) ?? ''
  }
  if (layoutMode === 'vertical') {
    const gen = d3.linkVertical<TreeLinkDatum, TreeNodeDatum>()
      .x(d => d.x)
      .y(d => d.y)
    return gen(link) ?? ''
  }
  const gen = d3.linkHorizontal<TreeLinkDatum, TreeNodeDatum>()
    .x(d => d.x)
    .y(d => d.y)
  return gen(link) ?? ''
}

function highlight ({
  nodeSelection,
  linkSelection,
  ids,
  styles,
  linkOpacity
}: {
  nodeSelection: d3.Selection<SVGGElement, TreeNodeDatum, any, any>
  linkSelection: d3.Selection<SVGPathElement, TreeLinkDatum, any, any>
  ids: string[]
  styles: GraphicStyles
  linkOpacity: number
}) {
  nodeSelection.interrupt('highlight')
  linkSelection.interrupt('highlight')

  if (!ids.length) {
    nodeSelection
      .transition('highlight')
      .duration(200)
      .style('opacity', 1)
    linkSelection
      .transition('highlight')
      .duration(200)
      .style('opacity', linkOpacity)
    return
  }

  nodeSelection.each((d, i, nodes) => {
    d3.select(nodes[i]).style('opacity', ids.includes(d.id) ? 1 : styles.unhighlightedOpacity)
  })
  linkSelection.each((d, i, nodes) => {
    const connected = ids.includes(d.source.id) || ids.includes(d.target.id)
    d3.select(nodes[i]).style('opacity', connected ? linkOpacity : linkOpacity * styles.unhighlightedOpacity)
  })
}

export const Tree = defineLayer<HierarchyPlotExtendContext, HierarchyPlotPluginParams, HierarchyPlotTreeParams>({
  name: layerName,
  defaultParams: DEFAULT_HIERARCHY_PLOT_TREE_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC,
  initShow: false,
  validator: (params) => {
    return validateObject(params, {
      layout: {
        toBe: '"horizontal" | "vertical" | "radial"',
        test: (value: any) => value === 'horizontal' || value === 'vertical' || value === 'radial'
      },
      nodeRadius: { toBeTypes: ['number'] },
      nodeStrokeColorType: { toBeOption: 'ColorType' },
      nodeStrokeWidth: { toBeTypes: ['number'] },
      linkColorType: { toBeOption: 'ColorType' },
      linkWidth: { toBeTypes: ['number'] },
      linkOpacity: { toBeTypes: ['number'] },
      labelVisible: { toBeTypes: ['boolean'] },
      labelColorType: { toBeOption: 'ColorType' },
      labelOffset: { toBeTypes: ['number'] },
      sort: { toBeTypes: ['Function'] }
    })
  },
  setup: {
    svg: ({ svgG, pluginParams$, layerParams$, context }) => {
      const destroy$ = new Subject<void>()
      const selection = d3.select(svgG)

      const linksG = selection
        .selectAll<SVGGElement, number>(`g.${linksGClassName}`)
        .data([0])
        .join('g')
        .attr('class', linksGClassName)

      const nodesG = selection
        .selectAll<SVGGElement, number>(`g.${nodesGClassName}`)
        .data([0])
        .join('g')
        .attr('class', nodesGClassName)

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
          const tree = computeTreeLayout({
            layout,
            visibleComputedData,
            layerParams,
            fontSizePx
          })

          const duration = styles.transitionDuration
          const ease = getD3TransitionEase(styles.transitionEase)
          const linkStroke = getColor(layerParams.linkColorType, theme)

          // radial 模式下 linkRadial 以原點為圓心，因此平移 linksG 至 (centerX, centerY)
          linksG.attr(
            'transform',
            tree.layout === 'radial' ? `translate(${tree.centerX}, ${tree.centerY})` : null
          )

          const linkSelection = linksG
            .selectAll<SVGPathElement, TreeLinkDatum>(`path.${linkClassName}`)
            .data(tree.links, d => d.id)
            .join(
              enter => {
                const path = enter.append('path')
                  .attr('class', linkClassName)
                  .attr('fill', 'none')
                  .attr('stroke', linkStroke)
                  .attr('stroke-width', layerParams.linkWidth)
                  .style('opacity', duration > 0 ? 0 : layerParams.linkOpacity)
                  .attr('d', d => makeTreeLinkPath(tree.layout, d))
                if (duration > 0) {
                  path
                    .transition()
                    .duration(duration)
                    .ease(ease)
                    .style('opacity', layerParams.linkOpacity)
                }
                return path
              },
              update => {
                update
                  .attr('stroke', linkStroke)
                  .attr('stroke-width', layerParams.linkWidth)
                if (duration > 0) {
                  update
                    .transition()
                    .duration(duration)
                    .ease(ease)
                    .style('opacity', layerParams.linkOpacity)
                    .attr('d', d => makeTreeLinkPath(tree.layout, d))
                } else {
                  update
                    .style('opacity', layerParams.linkOpacity)
                    .attr('d', d => makeTreeLinkPath(tree.layout, d))
                }
                return update
              },
              exit => exit.remove()
            )

          const nodeSelection = nodesG
            .selectAll<SVGGElement, TreeNodeDatum>(`g.${nodeClassName}`)
            .data(tree.nodes, d => d.id)
            .join(
              enter => {
                const g = enter.append('g')
                  .attr('class', nodeClassName)
                  .style('cursor', 'pointer')
                  .attr('transform', d => `translate(${d.x}, ${d.y})`)
                if (duration > 0) {
                  g.style('opacity', 0)
                    .transition()
                    .duration(duration)
                    .ease(ease)
                    .style('opacity', 1)
                }
                return g
              },
              update => {
                if (duration > 0) {
                  update
                    .transition()
                    .duration(duration)
                    .ease(ease)
                    .attr('transform', d => `translate(${d.x}, ${d.y})`)
                    .style('opacity', 1)
                } else {
                  update
                    .attr('transform', d => `translate(${d.x}, ${d.y})`)
                    .style('opacity', 1)
                }
                return update
              },
              exit => exit.remove()
            )

          nodeSelection.each((d, i, nodes) => {
            const g = d3.select(nodes[i])
            const strokeColor = getDatumColor({
              colorType: layerParams.nodeStrokeColorType,
              datum: d.datum,
              theme
            })

            g.selectAll<SVGCircleElement, TreeNodeDatum>(`circle.${circleClassName}`)
              .data([d], item => item.id)
              .join('circle')
              .attr('class', circleClassName)
              .attr('r', layerParams.nodeRadius)
              .attr('fill', item => item.datum.color)
              .attr('stroke', strokeColor)
              .attr('stroke-width', layerParams.nodeStrokeWidth)

            const labelFill = getDatumColor({
              colorType: layerParams.labelColorType,
              datum: d.datum,
              theme
            })
            const rotDeg = (d.labelRotation * 180) / Math.PI

            g.selectAll<SVGTextElement, TreeNodeDatum>(`text.${labelClassName}`)
              .data(layerParams.labelVisible ? [d] : [], item => item.id)
              .join('text')
              .attr('class', labelClassName)
              .attr('text-anchor', d.labelAnchor)
              .attr('dominant-baseline', 'central')
              .attr('font-size', theme.fontSize)
              .attr('fill', labelFill)
              .attr('transform', rotDeg ? `rotate(${rotDeg})` : null)
              .attr('x', d.labelDx)
              .attr('y', d.labelDy)
              .text(d.datum.name)
          })

          return {
            nodeSelection,
            linkSelection,
            linkOpacity: layerParams.linkOpacity
          }
        })
      )

      rendered$.subscribe(({ nodeSelection }) => {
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
      })

      combineLatest({
        rendered: rendered$,
        highlight: context.treeHighlight$.pipe(map(data => data.map(d => d.id))),
        styles: pluginParams$.pipe(map(p => p.styles))
      }).pipe(
        takeUntil(destroy$),
        debounceTime(0)
      ).subscribe(data => {
        highlight({
          nodeSelection: data.rendered.nodeSelection,
          linkSelection: data.rendered.linkSelection,
          ids: data.highlight,
          styles: data.styles,
          linkOpacity: data.rendered.linkOpacity
        })
      })

      return () => {
        destroy$.next(undefined)
      }
    },
    canvas: ({ canvas, pluginParams$, layerParams$, context }) => {
      return createTreeCanvas({
        canvas,
        pluginName,
        layerName,
        size$: context.size$,
        layout$: context.layout$,
        visibleComputedData$: context.visibleComputedData$,
        layerParams$,
        theme$: context.theme$,
        fontSizePx$: context.fontSizePx$,
        treeHighlight$: context.treeHighlight$,
        styles$: pluginParams$.pipe(map(p => p.styles)),
        eventTrigger$: context.eventTrigger$
      })
    }
  }
})
