import { createTreeHighlight } from '../treeHighlight'
import * as d3 from 'd3'
import {
  combineLatest,
  map,
  debounceTime,
  shareReplay,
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
        debounceTime(0),
        takeUntil(destroy$),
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
                  .style('opacity', duration > 0 ? 0 : 1)
                  .attr('d', d => makeTreeLinkPath(tree.layout, d))
                if (duration > 0) {
                  path
                    .transition()
                    .duration(duration)
                    .ease(ease)
                    .style('opacity', 1)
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
                    .style('opacity', 1)
                    .attr('d', d => makeTreeLinkPath(tree.layout, d))
                } else {
                  update
                    .style('opacity', 1)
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
              .attr('pointer-events', 'none')
              .attr('r', layerParams.nodeRadius)
              .attr('fill', item => item.datum.color)
              .attr('stroke', strokeColor)
              .attr('stroke-width', layerParams.nodeStrokeWidth)

            g.selectAll<SVGEllipseElement, TreeNodeDatum>('ellipse').data([d]).join('ellipse')
              .attr('rx', layerParams.nodeRadius).attr('ry', layerParams.nodeRadius)
              .attr('fill', 'transparent').attr('stroke', strokeColor === 'none' ? 'none' : 'transparent')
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
            layerParams
          }
        }),
        shareReplay({ bufferSize: 1, refCount: true })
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

      let redraw = () => {}
      const motion = createTreeHighlight(() => redraw())
      combineLatest([rendered$, context.treeHighlightState$, pluginParams$])
        .pipe(takeUntil(destroy$)).subscribe(([{ nodeSelection, linkSelection, layerParams }, state, { styles }]) => {
          redraw = () => {
            // Keep highlight independent of the group's entry transition.
            nodeSelection.select('circle')
              .attr('opacity', d => motion.nodeOpacity(d.id))
              .attr('r', d => motion.radius(d.id, layerParams.nodeRadius))
              .attr('stroke-width', d => motion.strokeWidth(d.id, layerParams.nodeStrokeWidth))
            nodeSelection.select('text').attr('opacity', d => motion.nodeOpacity(d.id))
            linkSelection.attr('stroke-opacity', d => motion.linkOpacity(d.source.id, d.target.id, layerParams.linkOpacity))
          }
          motion.update(state, styles)
        })

      return () => {
        motion.stop()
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
        treeHighlightState$: context.treeHighlightState$,
        styles$: pluginParams$.pipe(map(p => p.styles)),
        eventTrigger$: context.eventTrigger$
      })
    }
  }
})
