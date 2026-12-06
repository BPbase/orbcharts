import * as d3 from 'd3'
import {
  combineLatest,
  map,
  debounceTime,
  takeUntil,
  Subject
} from 'rxjs'
import type { Theme } from '@orbcharts/core'
import { defineLayer, validateObject } from '@orbcharts/core'
import type {
  HierarchyPlotPluginParams,
  HierarchyPlotExtendContext,
  HierarchyPlotSunburstParams
} from '../types'
import { DEFAULT_HIERARCHY_PLOT_SUNBURST_PARAMS } from '../defaults'
import { getDatumColor, createClassName } from '../../../utils/orbchartsUtils'
import { getD3TransitionEase } from '../../../utils/d3Utils'
import type { GraphicStyles } from '../../../types/PluginParams'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import {
  computeSunburstLayout,
  truncateLabel,
  estimateTextWidth,
  type SunburstArcDatum
} from '../hierarchyLayout'
import { createSunburstCanvas } from './SunburstCanvas'

const pluginName = 'HierarchyPlot'
const layerName = 'Sunburst'

const centerClassName = createClassName(pluginName, layerName, 'center')
const arcGroupClassName = createClassName(pluginName, layerName, 'arc-g')
const arcPathClassName = createClassName(pluginName, layerName, 'arc')
const arcLabelClassName = createClassName(pluginName, layerName, 'label')

export function makeSunburstArcGenerator (
  layerParams: HierarchyPlotSunburstParams,
  outerRadiusPx: number
): d3.Arc<any, SunburstArcDatum> {
  return d3.arc<SunburstArcDatum>()
    .startAngle(d => d.startAngle)
    .endAngle(d => d.endAngle)
    .padAngle(layerParams.padAngle)
    .padRadius(outerRadiusPx / 2)
    .innerRadius(d => d.innerRadius)
    .outerRadius(d => Math.max(d.innerRadius, d.outerRadius))
    .cornerRadius(layerParams.cornerRadius)
}

export function computeSunburstLabelInfo (
  d: SunburstArcDatum,
  fontSizePx: number,
  measure: (text: string) => number
): { visible: boolean, x: number, y: number, rotationRad: number, text: string } {
  const midAngle = (d.startAngle + d.endAngle) / 2
  const midRadius = (d.innerRadius + d.outerRadius) / 2
  const arcSpanPx = (d.endAngle - d.startAngle) * midRadius
  const radialThickness = d.outerRadius - d.innerRadius

  if (arcSpanPx < fontSizePx * 0.9 || radialThickness < fontSizePx * 0.9) {
    return { visible: false, x: 0, y: 0, rotationRad: 0, text: '' }
  }

  const maxTextWidth = Math.max(0, radialThickness - 8)
  const text = truncateLabel(d.datum.name, maxTextWidth, measure)
  if (!text) {
    return { visible: false, x: 0, y: 0, rotationRad: 0, text: '' }
  }

  const x = midRadius * Math.sin(midAngle)
  const y = -midRadius * Math.cos(midAngle)
  const isRightSide = midAngle < Math.PI
  const rotationRad = isRightSide ? midAngle - Math.PI / 2 : midAngle + Math.PI / 2

  return { visible: true, x, y, rotationRad, text }
}

function highlight ({ selection, ids, styles }: {
  selection: d3.Selection<SVGGElement, SunburstArcDatum, any, any>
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

export const Sunburst = defineLayer<HierarchyPlotExtendContext, HierarchyPlotPluginParams, HierarchyPlotSunburstParams>({
  name: layerName,
  defaultParams: DEFAULT_HIERARCHY_PLOT_SUNBURST_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC,
  reuseSetupOnParamsChange: true,
  initShow: false,
  validator: (params) => {
    return validateObject(params, {
      outerRadius: { toBeTypes: ['number'] },
      innerRadius: { toBeTypes: ['number'] },
      padAngle: { toBeTypes: ['number'] },
      cornerRadius: { toBeTypes: ['number'] },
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
      const selection = d3.select(svgG)
      const displayed = new WeakMap<SVGPathElement, SunburstArcDatum>()

      const centerG = selection
        .selectAll<SVGGElement, number>(`g.${centerClassName}`)
        .data([0])
        .join('g')
        .attr('class', centerClassName)

      context.layout$
        .pipe(takeUntil(destroy$))
        .subscribe(layout => {
          selection.attr('transform', `translate(${layout.left}, ${layout.top})`)
        })

      const arcGroupSelection$ = combineLatest({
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
          const sunburst = computeSunburstLayout({
            layout,
            visibleComputedData,
            layerParams
          })

          centerG.attr('transform', `translate(${sunburst.cx}, ${sunburst.cy})`)

          const arcGen = makeSunburstArcGenerator(layerParams, sunburst.outerRadiusPx)
          const duration = styles.transitionDuration
          const ease = getD3TransitionEase(styles.transitionEase)

          const groups = centerG
            .selectAll<SVGGElement, SunburstArcDatum>(`g.${arcGroupClassName}`)
            .data(sunburst.arcs, d => d.id)
            .join('g')
            .attr('class', arcGroupClassName)
            .style('cursor', 'pointer')

          groups.each((d, i, nodes) => {
            const g = d3.select(nodes[i])
            const strokeColor = getDatumColor({
              colorType: layerParams.strokeColorType,
              datum: d.datum,
              theme
            })

            const path = g
              .selectAll<SVGPathElement, SunburstArcDatum>(`path.${arcPathClassName}`)
              .data([d], item => item.id)
              .join('path')
              .attr('class', arcPathClassName)
              .attr('fill', item => item.datum.color)
              .attr('stroke', strokeColor)
              .attr('stroke-width', layerParams.strokeWidth)

            const node = path.node()!
            if (duration > 0) {
              path.interrupt('geometry').transition('geometry').duration(duration).ease(ease)
                .attrTween('d', () => {
                  const from = displayed.get(node) ?? { ...d, endAngle: d.startAngle }
                  const start = d3.interpolateNumber(from.startAngle, d.startAngle)
                  const end = d3.interpolateNumber(from.endAngle, d.endAngle)
                  const inner = d3.interpolateNumber(from.innerRadius, d.innerRadius)
                  const outer = d3.interpolateNumber(from.outerRadius, d.outerRadius)
                  return t => {
                    const frame = { ...d, startAngle: start(t), endAngle: end(t), innerRadius: inner(t), outerRadius: outer(t) }
                    displayed.set(node, frame)
                    return arcGen(frame) ?? ''
                  }
                })
            } else {
              path.interrupt('geometry')
              displayed.set(node, d)
              path.attr('d', arcGen(d) ?? '')
            }

            // 標籤
            const labelInfo = layerParams.labelVisible
              ? computeSunburstLabelInfo(d, fontSizePx, str => estimateTextWidth(str, fontSizePx))
              : { visible: false, x: 0, y: 0, rotationRad: 0, text: '' }

            const label = g
              .selectAll<SVGTextElement, SunburstArcDatum>(`text.${arcLabelClassName}`)
              .data(labelInfo.visible ? [d] : [], item => item.id)
              .join('text')
              .attr('class', arcLabelClassName)
              .attr('text-anchor', 'middle')
              .attr('dominant-baseline', 'central')
              .attr('font-size', theme.fontSize)
              .attr('fill', getDatumColor({
                colorType: layerParams.labelColorType,
                datum: d.datum,
                theme
              }))
              .style('pointer-events', 'none')
              .text(labelInfo.text)

            const deg = (labelInfo.rotationRad * 180) / Math.PI
            const transform = `translate(${labelInfo.x}, ${labelInfo.y}) rotate(${deg})`
            if (duration > 0) {
              label
                .attr('transform', transform)
                .style('opacity', 0)
                .transition()
                .duration(duration)
                .ease(ease)
                .style('opacity', 1)
            } else {
              label
                .attr('transform', transform)
                .style('opacity', 1)
            }
          })

          return groups
        })
      )

      arcGroupSelection$.subscribe(groups => {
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
        groups: arcGroupSelection$,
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
        selection.selectAll('path').interrupt('geometry')
        destroy$.next(undefined)
      }
    },
    canvas: ({ canvas, pluginParams$, layerParams$, context }) => {
      return createSunburstCanvas({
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
