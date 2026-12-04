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
  HierarchyPlotIcicleParams
} from '../types'
import { DEFAULT_HIERARCHY_PLOT_ICICLE_PARAMS } from '../defaults'
import { getDatumColor, createClassName } from '../../../utils/orbchartsUtils'
import { getD3TransitionEase } from '../../../utils/d3Utils'
import type { GraphicStyles } from '../../../types/PluginParams'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import {
  computeIcicleLayout,
  truncateLabel,
  estimateTextWidth,
  type IcicleCellDatum
} from '../hierarchyLayout'
import { createIcicleCanvas } from './IcicleCanvas'

const pluginName = 'HierarchyPlot'
const layerName = 'Icicle'

const cellGroupClassName = createClassName(pluginName, layerName, 'cell')
const rectClassName = createClassName(pluginName, layerName, 'rect')
const labelClassName = createClassName(pluginName, layerName, 'label')

export function computeIcicleLabelInfo (
  cell: IcicleCellDatum,
  fontSizePx: number,
  measure: (text: string) => number
): { visible: boolean, x: number, y: number, text: string } {
  const padX = 6
  if (cell.height < fontSizePx + 4 || cell.width < fontSizePx * 1.5) {
    return { visible: false, x: 0, y: 0, text: '' }
  }
  const text = truncateLabel(cell.datum.name, cell.width - padX * 2, measure)
  if (!text) {
    return { visible: false, x: 0, y: 0, text: '' }
  }
  const padY = Math.min(6, (cell.height - fontSizePx) / 2)
  return {
    visible: true,
    x: padX,
    y: padY,
    text
  }
}

function highlight ({ selection, ids, styles }: {
  selection: d3.Selection<SVGGElement, IcicleCellDatum, any, any>
  ids: string[]
  styles: GraphicStyles
}) {
  selection.interrupt('highlight')

  if (!ids.length) {
    selection
      .transition('highlight')
      .duration(200)
      .style('opacity', 1)
    return
  }

  selection.each((d, i, nodes) => {
    d3.select(nodes[i]).style('opacity', ids.includes(d.id) ? 1 : styles.unhighlightedOpacity)
  })
}

export const Icicle = defineLayer<HierarchyPlotExtendContext, HierarchyPlotPluginParams, HierarchyPlotIcicleParams>({
  name: layerName,
  defaultParams: DEFAULT_HIERARCHY_PLOT_ICICLE_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC,
  initShow: false,
  validator: (params) => {
    return validateObject(params, {
      direction: {
        toBe: '"left-right" | "top-bottom"',
        test: (value: any) => value === 'left-right' || value === 'top-bottom'
      },
      padding: { toBeTypes: ['number'] },
      cornerRadius: { toBeTypes: ['number'] },
      labelVisible: { toBeTypes: ['boolean'] },
      labelColorType: { toBeOption: 'ColorType' },
      sort: { toBeTypes: ['Function'] }
    })
  },
  setup: {
    svg: ({ svgG, pluginParams$, layerParams$, context }) => {
      const destroy$ = new Subject<void>()
      const selection = d3.select(svgG)

      context.layout$
        .pipe(takeUntil(destroy$))
        .subscribe(layout => {
          selection.attr('transform', `translate(${layout.left}, ${layout.top})`)
        })

      const cellSelection$ = combineLatest({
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
          const cells = computeIcicleLayout({
            layout,
            visibleComputedData,
            layerParams
          })

          const duration = styles.transitionDuration
          const ease = getD3TransitionEase(styles.transitionEase)
          const isHorizontal = layerParams.direction === 'left-right'

          const groups = selection
            .selectAll<SVGGElement, IcicleCellDatum>(`g.${cellGroupClassName}`)
            .data(cells, d => d.id)
            .join(
              enter => enter.append('g')
                .attr('class', cellGroupClassName)
                .style('cursor', 'pointer')
                .attr('transform', d => `translate(${d.x}, ${d.y})`),
              update => {
                if (duration > 0) {
                  update
                    .transition()
                    .duration(duration)
                    .ease(ease)
                    .attr('transform', d => `translate(${d.x}, ${d.y})`)
                } else {
                  update.attr('transform', d => `translate(${d.x}, ${d.y})`)
                }
                return update
              },
              exit => exit.remove()
            )

          groups.each((d, i, nodes) => {
            const g = d3.select(nodes[i])
            const r = Math.min(layerParams.cornerRadius, d.width / 2, d.height / 2)

            const rect = g
              .selectAll<SVGRectElement, IcicleCellDatum>(`rect.${rectClassName}`)
              .data([d], item => item.id)
              .join(
                enter => enter.append('rect')
                  .attr('class', rectClassName)
                  .attr('width', item => (duration > 0 && isHorizontal) ? 0 : item.width)
                  .attr('height', item => (duration > 0 && !isHorizontal) ? 0 : item.height),
                update => update,
                exit => exit.remove()
              )
              .attr('rx', r)
              .attr('ry', r)
              .attr('fill', item => item.datum.color)

            if (duration > 0) {
              rect
                .transition()
                .duration(duration)
                .ease(ease)
                .attr('width', item => item.width)
                .attr('height', item => item.height)
            } else {
              rect
                .attr('width', item => item.width)
                .attr('height', item => item.height)
            }

            const labelInfo = layerParams.labelVisible
              ? computeIcicleLabelInfo(d, fontSizePx, str => estimateTextWidth(str, fontSizePx))
              : { visible: false, x: 0, y: 0, text: '' }

            const text = g
              .selectAll<SVGTextElement, IcicleCellDatum>(`text.${labelClassName}`)
              .data(labelInfo.visible ? [d] : [], item => item.id)
              .join('text')
              .attr('class', labelClassName)
              .attr('x', labelInfo.x)
              .attr('y', labelInfo.y)
              .attr('dominant-baseline', 'hanging')
              .attr('text-anchor', 'start')
              .attr('font-size', theme.fontSize)
              .attr('fill', getDatumColor({
                colorType: layerParams.labelColorType,
                datum: d.datum,
                theme
              }))
              .style('pointer-events', 'none')
              .text(labelInfo.text)

            if (duration > 0) {
              text
                .style('opacity', 0)
                .transition()
                .duration(duration)
                .ease(ease)
                .style('opacity', 1)
            } else {
              text.style('opacity', 1)
            }
          })

          return groups
        })
      )

      cellSelection$.subscribe(groups => {
        groups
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
        groups: cellSelection$,
        highlight: context.treeHighlight$.pipe(map(data => data.map(d => d.id))),
        styles: pluginParams$.pipe(map(p => p.styles))
      }).pipe(
        takeUntil(destroy$),
        debounceTime(0)
      ).subscribe(data => {
        highlight({
          selection: data.groups,
          ids: data.highlight,
          styles: data.styles
        })
      })

      return () => {
        destroy$.next(undefined)
      }
    },
    canvas: ({ canvas, pluginParams$, layerParams$, context }) => {
      return createIcicleCanvas({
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
