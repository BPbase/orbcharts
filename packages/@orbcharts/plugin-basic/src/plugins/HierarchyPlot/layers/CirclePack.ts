import { dimOpacity } from '../../../../../../shared/highlight'
import { highlightOpacity } from '../../../utils/highlightOpacity'
import * as d3 from 'd3'
import {
  combineLatest,
  map,
  debounceTime,
  takeUntil,
  Subject,
  BehaviorSubject
} from 'rxjs'
import type { Theme } from '@orbcharts/core'
import { defineLayer, validateObject } from '@orbcharts/core'
import type {
  HierarchyPlotPluginParams,
  HierarchyPlotExtendContext,
  HierarchyPlotCirclePackParams
} from '../types'
import { DEFAULT_HIERARCHY_PLOT_CIRCLE_PACK_PARAMS } from '../defaults'
import { getColor, getDatumColor, createClassName, createUniID } from '../../../utils/orbchartsUtils'
import { getD3TransitionEase } from '../../../utils/d3Utils'
import type { GraphicStyles } from '../../../types/PluginParams'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import {
  computeCirclePackLayout,
  projectCirclePackNodes,
  findHierarchyNodeById,
  getAncestorPath,
  computeBreadcrumbLayout,
  truncateLabel,
  estimateTextWidth,
  type CirclePackView,
  type ProjectedCirclePackNode
} from '../hierarchyLayout'
import { renderBreadcrumbSvg } from '../breadcrumbUtils'
import { createCirclePackCanvas } from './CirclePackCanvas'

const pluginName = 'HierarchyPlot'
const layerName = 'CirclePack'

const clipGClassName = createClassName(pluginName, layerName, 'clip-g')
const nodeClassName = createClassName(pluginName, layerName, 'node')
const labelClassName = createClassName(pluginName, layerName, 'label')
const breadcrumbClassName = createClassName(pluginName, layerName, 'breadcrumb')

export function getCirclePackFillOpacity (node: { isRoot: boolean, isLeaf: boolean }): number {
  if (node.isLeaf) return 0.9
  if (node.isRoot) return 0.08
  return 0.2
}

export function getCirclePackStrokeOpacity (node: { isRoot: boolean, isLeaf: boolean }): number {
  if (node.isLeaf) return 0.15
  if (node.isRoot) return 0.18
  return 0.25
}

export function computeCirclePackLabelInfo (
  node: ProjectedCirclePackNode,
  focusId: string,
  zoomable: boolean,
  fontSizePx: number,
  theme: Theme,
  layerParams: HierarchyPlotCirclePackParams
): { visible: boolean, text: string, fill: string, fontWeight: string } {
  if (!layerParams.labelVisible) {
    return { visible: false, text: '', fill: '', fontWeight: '400' }
  }

  const shouldShow = zoomable
    ? node.parentId === focusId
    : node.isLeaf

  if (!shouldShow || node.screenR < fontSizePx * 1.05) {
    return { visible: false, text: '', fill: '', fontWeight: '400' }
  }

  const maxWidth = node.screenR * 1.75
  const text = truncateLabel(node.datum.name, maxWidth, str => estimateTextWidth(str, fontSizePx))
  if (!text) {
    return { visible: false, text: '', fill: '', fontWeight: '400' }
  }

  const fill = node.isLeaf
    ? getDatumColor({ colorType: layerParams.labelColorType, datum: node.datum, theme })
    : getColor('primary', theme)

  return {
    visible: true,
    text,
    fill,
    fontWeight: node.isLeaf ? '400' : '600'
  }
}

export function resolveCirclePackZoomTarget (
  clicked: ProjectedCirclePackNode,
  currentFocusId: string,
  rootId: string
): { shouldZoom: boolean, nextFocusId: string | null } {
  if (!clicked.isLeaf) {
    if (clicked.id === currentFocusId) {
      // 點擊目前焦點圓：返回上一層
      if (clicked.parentId == null) {
        return { shouldZoom: false, nextFocusId: null }
      }
      return {
        shouldZoom: true,
        nextFocusId: clicked.parentId === rootId ? null : clicked.parentId
      }
    }
    return {
      shouldZoom: true,
      nextFocusId: clicked.id === rootId ? null : clicked.id
    }
  }

  // 點擊葉節點：若其父群組尚未聚焦，放大至父群組
  if (clicked.parentId && clicked.parentId !== currentFocusId) {
    return {
      shouldZoom: true,
      nextFocusId: clicked.parentId === rootId ? null : clicked.parentId
    }
  }

  return { shouldZoom: false, nextFocusId: null }
}

function highlight ({ circleSelection, labelSelection, ids, styles }: {
  circleSelection: d3.Selection<SVGCircleElement, ProjectedCirclePackNode, any, any>
  labelSelection: d3.Selection<SVGTextElement, ProjectedCirclePackNode, any, any>
  ids: string[]
  styles: GraphicStyles
}) {
  const active = new Set(ids)
  const capped = (id: string, base: number) =>
    !active.size || active.has(id) ? base : dimOpacity(base, styles.unhighlightedOpacity)
  const fill = (d: ProjectedCirclePackNode) => capped(d.id, getCirclePackFillOpacity(d))
  const stroke = (d: ProjectedCirclePackNode) => capped(d.id, getCirclePackStrokeOpacity(d))
  const duration = active.size ? styles.highlightEnterDuration : styles.highlightLeaveDuration
  circleSelection.interrupt('highlight')
  if (duration) circleSelection.transition('highlight').duration(duration).attr('fill-opacity', fill).attr('stroke-opacity', stroke)
  else circleSelection.attr('fill-opacity', fill).attr('stroke-opacity', stroke)
  highlightOpacity(labelSelection, active.size > 0, styles, d =>
    !active.size ? 1 : active.has(d.id) ? 1 : styles.unhighlightedOpacity)
}

export const CirclePack = defineLayer<HierarchyPlotExtendContext, HierarchyPlotPluginParams, HierarchyPlotCirclePackParams>({
  name: layerName,
  defaultParams: DEFAULT_HIERARCHY_PLOT_CIRCLE_PACK_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC,
  initShow: false,
  validator: (params) => {
    return validateObject(params, {
      padding: { toBeTypes: ['number'] },
      zoomable: { toBeTypes: ['boolean'] },
      strokeColorType: { toBeOption: 'ColorType' },
      strokeWidth: { toBeTypes: ['number'] },
      labelVisible: { toBeTypes: ['boolean'] },
      labelColorType: { toBeOption: 'ColorType' },
      sort: { toBeTypes: ['Function'] }
    })
  },
  setup: {
    svg: ({ svgG, pluginParams$, layerParams$, context }) => {
      const destroy$ = new Subject<void>()
      const focusId$ = new BehaviorSubject<string | null>(null)
      const selection = d3.select(svgG)

      const clipPathId = createUniID(pluginName, layerName, 'clip')
      const defs = selection.append('defs')
      const clipRect = defs
        .append('clipPath')
        .attr('id', clipPathId)
        .append('rect')

      const clipG = selection
        .append('g')
        .attr('class', clipGClassName)
        .attr('clip-path', `url(#${clipPathId})`)

      const circlesG = clipG.append('g')
      const labelsG = clipG.append('g').style('pointer-events', 'none')

      let currentView: CirclePackView | null = null
      let zoomTimer: d3.Timer | null = null

      context.layout$
        .pipe(takeUntil(destroy$))
        .subscribe(layout => {
          selection.attr('transform', `translate(${layout.left}, ${layout.top})`)
        })

      layerParams$
        .pipe(takeUntil(destroy$))
        .subscribe(params => {
          if (!params.zoomable && focusId$.getValue() !== null) {
            focusId$.next(null)
          }
        })

      const rendered$ = combineLatest({
        layout: context.layout$,
        visibleComputedData: context.visibleComputedData$,
        layerParams: layerParams$,
        theme: context.theme$,
        fontSizePx: context.fontSizePx$,
        styles: pluginParams$.pipe(map(p => p.styles)),
        focusId: focusId$
      }).pipe(
        takeUntil(destroy$),
        debounceTime(0),
        map(({ layout, visibleComputedData, layerParams, theme, fontSizePx, styles, focusId }) => {
          zoomTimer?.stop()
          zoomTimer = null

          const headerGap = 6
          const breadcrumbHeight = Math.round(fontSizePx + 14)
          const headerHeight = layerParams.zoomable ? breadcrumbHeight + headerGap : 0

          clipRect
            .attr('x', 0)
            .attr('y', headerHeight)
            .attr('width', Math.max(0, layout.width))
            .attr('height', Math.max(0, layout.height - headerHeight))

          const pack = computeCirclePackLayout({
            layout,
            visibleComputedData,
            layerParams,
            headerHeight
          })

          const rootId = pack.root.data.id
          const focusNode = layerParams.zoomable
            ? findHierarchyNodeById(pack.root, focusId)
            : pack.root
          const currentFocusId = focusNode.data.id

          if (layerParams.zoomable) {
            const ancestors = getAncestorPath(focusNode)
            const { items } = computeBreadcrumbLayout({
              ancestors,
              width: layout.width,
              fontSizePx
            })
            renderBreadcrumbSvg({
              selection,
              className: breadcrumbClassName,
              items,
              theme,
              fontSizePx,
              onSelect: (item) => {
                focusId$.next(item.id === rootId ? null : item.id)
              }
            })
          } else {
            selection.selectAll(`g.${breadcrumbClassName}`).remove()
          }

          const targetView: CirclePackView = [focusNode.x, focusNode.y, Math.max(1e-6, focusNode.r * 2)]
          const fromView: CirclePackView = currentView ?? targetView

          const strokeColor = getColor(layerParams.strokeColorType, theme)

          const applyView = (view: CirclePackView) => {
            currentView = view
            const projected = projectCirclePackNodes(
              pack.nodes,
              view,
              pack.centerX,
              pack.centerY,
              pack.diameter
            )

            const circleSelection = circlesG
              .selectAll<SVGCircleElement, ProjectedCirclePackNode>(`circle.${nodeClassName}`)
              .data(projected, d => d.id)
              .join('circle')
              .attr('class', nodeClassName)
              .style('cursor', 'pointer')
              .attr('cx', d => d.screenX)
              .attr('cy', d => d.screenY)
              .attr('r', d => Math.max(0, d.screenR))
              .attr('fill', d => d.datum.color)
              .attr('fill-opacity', d => getCirclePackFillOpacity(d))
              .attr('stroke', strokeColor)
              .attr('stroke-opacity', d => getCirclePackStrokeOpacity(d))
              .attr('stroke-width', layerParams.strokeWidth)

            const labelData = projected
              .map(node => ({
                node,
                label: computeCirclePackLabelInfo(node, currentFocusId, layerParams.zoomable, fontSizePx, theme, layerParams)
              }))
              .filter(item => item.label.visible)

            const labelSelection = labelsG
              .selectAll<SVGTextElement, ProjectedCirclePackNode>(`text.${labelClassName}`)
              .data(labelData.map(item => item.node), d => d.id)
              .join('text')
              .attr('class', labelClassName)
              .attr('x', d => d.screenX)
              .attr('y', d => d.screenY)
              .attr('text-anchor', 'middle')
              .attr('dominant-baseline', 'central')
              .attr('font-size', theme.fontSize)
              .each((d, i, nodes) => {
                const info = labelData[i].label
                d3.select(nodes[i])
                  .attr('fill', info.fill)
                  .attr('font-weight', info.fontWeight)
                  .text(info.text)
              })

            return { circleSelection, labelSelection }
          }

          const viewChanged =
            Math.abs(fromView[0] - targetView[0]) > 0.5 ||
            Math.abs(fromView[1] - targetView[1]) > 0.5 ||
            Math.abs(fromView[2] - targetView[2]) > 0.5

          if (layerParams.zoomable && viewChanged && styles.viewportTransitionDuration > 0) {
            const interp = d3.interpolateZoom(fromView, targetView)
            const duration = styles.viewportTransitionDuration
            const ease = getD3TransitionEase(styles.transitionEase)
            const initial = applyView(fromView)

            zoomTimer = d3.timer(elapsed => {
              const t = Math.min(1, elapsed / duration)
              applyView(interp(ease(t)) as CirclePackView)
              if (t >= 1) {
                zoomTimer?.stop()
                zoomTimer = null
                applyView(targetView)
              }
            })

            return {
              ...initial,
              zoomable: layerParams.zoomable,
              currentFocusId,
              rootId
            }
          }

          const finalRendered = applyView(targetView)
          return {
            ...finalRendered,
            zoomable: layerParams.zoomable,
            currentFocusId,
            rootId
          }
        })
      )

      rendered$.subscribe(({ circleSelection, zoomable, currentFocusId, rootId }) => {
        circleSelection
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
            if (zoomable) {
              const { shouldZoom, nextFocusId } = resolveCirclePackZoomTarget(d, currentFocusId, rootId)
              if (shouldZoom) {
                context.eventTrigger$.next({
                  eventName: 'mouseout',
                  pluginName,
                  layerName,
                  target: d.datum,
                  event
                })
                focusId$.next(nextFocusId)
              }
            }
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
          circleSelection: data.rendered.circleSelection,
          labelSelection: data.rendered.labelSelection,
          ids: data.highlight,
          styles: data.styles
        })
      })

      return () => {
        destroy$.next(undefined)
        focusId$.complete()
        zoomTimer?.stop()
      }
    },
    canvas: ({ canvas, pluginParams$, layerParams$, context }) => {
      return createCirclePackCanvas({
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
