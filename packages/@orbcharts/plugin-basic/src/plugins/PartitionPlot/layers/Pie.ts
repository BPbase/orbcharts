import { createHighlightMotion } from '../../../../../../shared/highlightMotion'
import * as d3 from 'd3'
import { combineLatest, debounceTime, Subject, takeUntil } from 'rxjs'
import { defineSVGLayer, validateObject } from '@orbcharts/core'
import type { PartitionPlotExtendContext, PartitionPlotPluginParams, PartitionPlotPieParams } from '../types'
import { DEFAULT_PIE_PARAMS } from '../defaults'
import { createClassName, getDatumColor } from '../../../utils/orbchartsUtils'
import { getD3Ease } from '../../../utils/d3Registry'
import { makePieData, type PieDatum } from '../utils'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'

const pluginName = 'PartitionPlot'
const layerName = 'Pie'
interface Geometry {
  x: number
  y: number
  innerRadius: number
  highlightedRadius: number
  outerRadius: number
  startAngle: number
  endAngle: number
}

export const Pie = defineSVGLayer<PartitionPlotExtendContext, PartitionPlotPluginParams, PartitionPlotPieParams>({
  name: layerName,
  defaultParams: DEFAULT_PIE_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC,
  initShow: false,
  reuseSetupOnParamsChange: true,
  validator: (params) => {
    const result = validateObject(params, {
      outerRadius: {
        toBeTypes: ['number'],
      },
      innerRadius: {
        toBeTypes: ['number'],
      },
      outerRadiusWhileHighlight: {
        toBeTypes: ['number'],
      },
      startAngle: {
        toBeTypes: ['number'],
      },
      endAngle: {
        toBeTypes: ['number'],
      },
      padAngle: {
        toBeTypes: ['number'],
      },
      strokeColorType: {
        toBeTypes: ['string'],
      },
      strokeWidth: {
        toBeTypes: ['number'],
      },
      cornerRadius: {
        toBeTypes: ['number'],
      }
    })

    return result
  },
  setup: ({ svgG, pluginParams$, layerParams$, context }) => {
    const destroy$ = new Subject<void>()
    const root = d3.select(svgG)
    const className = createClassName(pluginName, layerName, 'series')
    const pathClass = createClassName(pluginName, layerName, 'path')
    const displayed = new WeakMap<SVGGElement, Geometry>()
    let highlighted = new Set<string>()
    const motion = createHighlightMotion(() => {
      root.selectAll<SVGGElement, PieDatum>('g.' + className).each(function (slice) {
        this.firstElementChild?.setAttribute('opacity', String(motion.getOpacity(slice.id)))
      })
    })
    const emphasis = new WeakMap<SVGGElement, number>()
    const arc = d3.arc<Geometry>().padRadius(d => d.outerRadius)
    function paint(group: SVGGElement, shape: Geometry, slice: PieDatum) {
      const mix = emphasis.get(group) ?? Number(highlighted.has(slice.id))
      const path = group.firstElementChild!
      group.setAttribute('transform', `translate(${shape.x}, ${shape.y})`)
      path.setAttribute('d', arc({ ...shape, outerRadius: shape.outerRadius + mix * (shape.highlightedRadius - shape.outerRadius) }) ?? '')
      path.setAttribute('opacity', String(motion.getOpacity(slice.id)))
    }
    combineLatest([context.seriesHighlight$, pluginParams$]).pipe(takeUntil(destroy$)).subscribe(([data, plugin]) => {
      highlighted = new Set(data.map(d => d.id))
      motion.update([...highlighted], plugin.styles)
      root.selectAll<SVGGElement, PieDatum>('g.' + className).each(function (d) {
        const target = Number(highlighted.has(d.id))
        const from = emphasis.get(this) ?? 0
        d3.select(this).interrupt('highlight').transition('highlight')
          .duration(highlighted.size ? plugin.styles.highlightEnterDuration : plugin.styles.highlightLeaveDuration).ease(target ? d3.easeElastic : d3.easeCubic)
          .tween('emphasis', () => t => {
            emphasis.set(this, from + t * (target - from))
            const shape = displayed.get(this)
            if (shape) paint(this, shape, d)
          })
      })
    })
    combineLatest({
      panels: context.seriesContainerPosition$, series: context.visibleComputedSortedData$,
      layout: context.layout$, params: layerParams$, plugin: pluginParams$, theme: context.theme$
    }).pipe(debounceTime(0), takeUntil(destroy$)).subscribe(({ panels, series, layout, params, plugin, theme }) => {
      if (panels.length !== series.length) return
      root.attr('transform', `translate(${layout.left}, ${layout.top})`)
      arc.cornerRadius(params.cornerRadius).padAngle(params.padAngle)
      const slices = series.flatMap((data, i) => {
        const panel = panels[i]
        const radius = Math.min(panel.width, panel.height) / 2
        return makePieData({ data, ...params }).map(slice => ({
          ...slice, shape: {
            x: panel.centerX, y: panel.centerY, innerRadius: radius * params.innerRadius,
            highlightedRadius: radius * params.outerRadiusWhileHighlight,
            outerRadius: radius * params.outerRadius, startAngle: slice.startAngle, endAngle: slice.endAngle
          }
        }))
      })
      const groups = root.selectAll<SVGGElement, typeof slices[number]>('g.' + className)
        .data(slices, d => d.id).join(enter => {
          const group = enter.append('g').attr('class', className)
          group.append('path').attr('class', pathClass).style('cursor', 'pointer')
          return group
        }, update => update, exit => exit.interrupt('graphicMove').interrupt('highlight').remove())
      const paths = groups.select<SVGPathElement>('path')
        .attr('fill', d => d.data.color)
        .attr('stroke', d => getDatumColor({ datum: d.data, colorType: params.strokeColorType, theme }))
        .attr('stroke-width', params.strokeWidth)
      for (const eventName of ['mouseover', 'mousemove', 'mouseout', 'click'] as const) {
        paths.on(eventName, (event, d) => {
          if (eventName !== 'mouseover') event.stopPropagation()
          context.eventTrigger$.next({ eventName, pluginName, layerName, target: d.data, event })
        })
      }
      const transition = groups.interrupt('graphicMove').transition('graphicMove')
        .duration(plugin.styles.transitionDuration).ease(getD3Ease(plugin.styles.transitionEase))
        .tween('geometry', function (slice) {
          const from = displayed.get(this) ?? { ...slice.shape, startAngle: params.startAngle, endAngle: params.startAngle }
          const interpolate = d3.interpolateObject(from, slice.shape)
          return t => {
            const shape = interpolate(t)
            // Preserve stationary coordinates exactly during angle-only transitions.
            if (from.x === slice.shape.x) shape.x = from.x
            if (from.y === slice.shape.y) shape.y = from.y
            displayed.set(this, shape)
            paint(this, shape, slice)
          }
        })
      transition.end().then(() => context.eventTrigger$.next({
        eventName: 'transitionEnd', pluginName, layerName, target: null, event: undefined
      }), () => {})
    })
    return () => {
      motion.stop()
      destroy$.next()
      root.selectAll('g.' + className).interrupt('graphicMove').interrupt('highlight')
    }
  }
})
