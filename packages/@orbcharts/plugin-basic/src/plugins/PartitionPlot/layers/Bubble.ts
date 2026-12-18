import { dimOpacity } from '../../../../../../shared/highlight'
import { highlightOpacity } from '../../../utils/highlightOpacity'
import * as d3 from 'd3'
import { combineLatest, debounceTime, map, shareReplay, Subject, takeUntil } from 'rxjs'
import { defineSVGLayer, validateObject } from '@orbcharts/core'
import type { PartitionPlotExtendContext, PartitionPlotPluginParams, PartitionPlotBubbleParams } from '../types'
import { DEFAULT_PARTITION_PLOT_BUBBLE_PARAMS } from '../defaults'
import { getDatumColor } from '../../../utils/orbchartsUtils'
import type { ComputedDatumSeries } from '../../../types/ComputedData'
import type { ContainerPosition } from '../../../types/PluginParams'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import { getD3Ease } from '../../../utils/d3Registry'
import { renderCircleText } from '../../../utils/d3Graphics'
import { createForceBubbles, bubbleSimulation } from '../../../utils/createForceBubbles'
import { calcBubbleGridCenters, calcBubbleGroupCenters, calcBubbleGroupRadiusScale } from '../bubbleGroups'

type BubbleNode = ComputedDatumSeries & d3.SimulationNodeDatum & {
  x: number
  y: number
  radius: number
  displayedRadius: number
  targetX: number
  targetY: number
}

const pluginName = 'PartitionPlot'
const layerName = 'Bubble'
const baseLineHeight = 12
const groupPadding = 12

function placeBubbles (
  nodes: BubbleNode[], positions: Map<string, ContainerPosition>, params: PartitionPlotBubbleParams
) {
  if (params.groupBy === 'none') return
  const panels = d3.group(nodes, d => positions.get(d.id))
  const clusterOffsets = new Map<BubbleNode, { x: number, y: number }>()
  let radiusScale = 1
  for (const [panel, items] of panels) {
    if (!panel) continue
    const groups = d3.group(items, d => params.groupBy === 'datum' ? d.id : d.series)
    const centers = params.groupLayout === 'grid'
      ? calcBubbleGridCenters(Array.from(groups, ([key, list]) => ({ key, value: d3.sum(list, d => d.value) })),
        panel, params, groupPadding)
      : calcBubbleGroupCenters(Array.from(groups, ([series, list]) => ({ series, area: d3.sum(list, d => Math.PI * d.radius ** 2) })),
        panel, groupPadding)
    for (const [key, list] of groups) {
      const center = centers.get(key)!
      for (const node of list) {
        node.targetX = center.x
        node.targetY = center.y
      }
      if (params.groupBy === 'datum') {
        if (list[0].radius > 0) radiusScale = Math.min(radiusScale, center.r / list[0].radius)
      } else if (params.groupLayout === 'grid') {
        // Pack in local coordinates so sorting translates the entire series together.
        const packed = d3.packSiblings(list.map(node => ({
          node, r: node.radius + Math.max(0, params.force.collisionSpacing)
        })))
        const bounds = d3.packEnclose(packed)
        if (bounds.r > 0) {
          radiusScale = Math.min(radiusScale, center.r / bounds.r)
          for (const circle of packed) {
            clusterOffsets.set(circle.node, { x: circle.x - bounds.x, y: circle.y - bounds.y })
          }
        }
      } else {
        radiusScale = Math.min(radiusScale, calcBubbleGroupRadiusScale(
          [{ radii: list.map(d => d.radius), groupRadius: center.r }], params.force.collisionSpacing))
      }
    }
  }
  for (const node of nodes) {
    node.radius *= radiusScale
    const offset = clusterOffsets.get(node)
    if (offset) {
      node.targetX += offset.x * radiusScale
      node.targetY += offset.y * radiusScale
    }
  }
}

export const Bubble = defineSVGLayer<PartitionPlotExtendContext, PartitionPlotPluginParams, PartitionPlotBubbleParams>({
  name: layerName,
  defaultParams: DEFAULT_PARTITION_PLOT_BUBBLE_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC,
  initShow: true,
  validator: (params) => {
    const result = validateObject(params, {
      force: {
        toBeTypes: ['object']
      },
      bubbleLabel: {
        toBeTypes: ['object']
      },
      sizeScaleType: {
        toBe: '"area" | "radius"',
        test: (value) => value === 'area' || value === 'radius'
      },
      groupBy: {
        toBe: '"none" | "series" | "datum"',
        test: (value) => value === 'none' || value === 'series' || value === 'datum'
      },
      groupLayout: {
        toBe: '"natural" | "grid"',
        test: value => value === 'natural' || value === 'grid'
      },
      gridRows: {
        toBe: '"auto" | positive integer',
        test: value => value === 'auto' || (Number.isInteger(value) && value > 0)
      },
      gridColumns: {
        toBe: '"auto" | positive integer',
        test: value => value === 'auto' || (Number.isInteger(value) && value > 0)
      },
      sortOrder: {
        toBe: '"asc" | "desc"',
        test: value => value === 'asc' || value === 'desc'
      },
      labelOnly: {
        toBeTypes: ['boolean']
      }
    })
    if (params.force) {
      const forceResult = validateObject(params.force, {
        velocityDecay: {
          toBeTypes: ['number']
        },
        collisionSpacing: {
          toBeTypes: ['number']
        },
        strength: {
          toBeTypes: ['number']
        },
      })
      if (forceResult.status === 'error') {
        return forceResult
      }
    }
    if (params.bubbleLabel) {
      const bubbleLabelResult = validateObject(params.bubbleLabel, {
        labelFn: {
          toBeTypes: ['Function'],
        },
        colorType: {
          toBeOption: 'ColorType'
        },
        fillRate: {
          toBeTypes: ['number']
        },
        lineHeight: {
          toBeTypes: ['number']
        },
        maxLineLength: {
          toBeTypes: ['number']
        },
      })
      if (bubbleLabelResult.status === 'error') {
        return bubbleLabelResult
      }
    }
    return result
  },
  setup: ({ svgG, pluginParams$, layerParams$, context }) => {
    const destroy$ = new Subject<void>()
    const root = d3.select(svgG)
    const bubbles = createForceBubbles<BubbleNode>('reheat')
    const collision = d3.forceCollide<BubbleNode>()
    const charge = d3.forceManyBody<BubbleNode>()
    const simulation = bubbles.rebuild(() => bubbleSimulation(0.3, { collision, charge }))

    const selection$ = combineLatest({
      series: context.visibleComputedSortedData$,
      positions: context.DatumContainerPositionMap$,
      layout: context.layout$,
      params: layerParams$,
      plugin: pluginParams$,
      theme: context.theme$
    }).pipe(
      debounceTime(0),
      map(({ series, positions, layout, params, plugin, theme }) => {
        root.attr('transform', `translate(${layout.left},${layout.top})`)
        // The keyed SVG groups retain the live simulation nodes across layer setup calls.
        const previous = root.selectAll<SVGGElement, BubbleNode>('g.bubble')
        const byId = new Map(previous.data().map(node => [node.id, node]))
        const data = series.flat().filter(d => positions.get(d.id))
        const weight = (d: ComputedDatumSeries) => params.sizeScaleType === 'area'
          ? Math.sqrt(Math.max(0, d.value ?? 0)) : Math.max(0, d.value ?? 0)
        const norm = Math.sqrt(d3.sum(data, d => weight(d) ** 2))
        const scale = norm ? Math.max(0, Math.min(layout.width, layout.height)) * 0.45 / norm : 0
        const nodes: BubbleNode[] = data.map(d => {
          const panel = positions.get(d.id)!
          const node = byId.get(d.id) ?? {
            x: panel.startX + panel.width * Math.random(),
            y: panel.startY + panel.height * Math.random(),
            displayedRadius: 0
          }
          return Object.assign(node, d, {
            radius: weight(d) * scale, targetX: panel.centerX, targetY: panel.centerY
          })
        })
        placeBubbles(nodes, positions, params)
        const fixedSlots = params.groupBy === 'datum' || (params.groupBy === 'series' && params.groupLayout === 'grid')
        if (fixedSlots) {
          for (const d of nodes) {
            if (!byId.has(d.id) || plugin.styles.transitionDuration === 0) {
              d.x = d.targetX
              d.y = d.targetY
              d.vx = d.vy = 0
            }
          }
        }
        const groups = previous.data(nodes, d => d.id).join(enter => {
          const group = enter.append('g').attr('class', 'bubble').attr('cursor', 'pointer')
            .attr('font-size', baseLineHeight).attr('text-anchor', 'middle')
          group.append('circle').attr('class', 'node').attr('r', 0)
          const label = group.append('g').attr('class', 'bubble-label').attr('pointer-events', 'none')
          label.append('text')
          return group
        }).attr('transform', d => `translate(${d.x},${d.y})`)

        groups.select('circle').attr('fill', d => params.labelOnly ? 'transparent' : d.color)
        let radiusChanged = false
        groups.each(function (d) {
          const label = d3.select(this).select<SVGGElement>('.bubble-label')
          const text = params.bubbleLabel.labelFn(d)
          if (text) {
            label.call(renderCircleText, {
              text, radius: params.bubbleLabel.fillRate,
              lineHeight: baseLineHeight * params.bubbleLabel.lineHeight,
              isBreakAll: !params.labelOnly && text.length > params.bubbleLabel.maxLineLength && params.bubbleLabel.wordBreakAll
            })
          }
          label.attr('display', text ? null : 'none')
            .attr('opacity', params.labelOnly ? 1 : 0.8)
            .attr('fill', params.labelOnly ? d.color : getDatumColor({ datum: d, colorType: params.bubbleLabel.colorType, theme }))
          const circle = this.querySelector('circle')!
          const updateRadius = (r: number) => {
            radiusChanged ||= r !== d.displayedRadius
            d.displayedRadius = r
            circle.setAttribute('r', String(r))
            label.attr('transform', `scale(${r})`)
          }
          const duration = plugin.styles.transitionDuration
          const group = d3.select(this).interrupt('radius')
          if (duration > 0 && d.displayedRadius !== d.radius) {
            updateRadius(d.displayedRadius)
            group.transition('radius').duration(duration).ease(getD3Ease(plugin.styles.transitionEase)).tween('size', () => {
              const radiusAt = d3.interpolateNumber(d.displayedRadius, d.radius)
              return t => updateRadius(radiusAt(t))
            })
          } else updateRadius(d.radius)
        })

        // Apply repulsion only where the layout leaves individual positions to the simulation.
        simulation.velocityDecay(fixedSlots ? 0.5 : params.force.velocityDecay)
        const forceRadius = (d: BubbleNode) => byId.has(d.id) ? d.displayedRadius : d.radius
        const collisionRadius = (d: BubbleNode) => forceRadius(d) + params.force.collisionSpacing
        const repulsion = (d: BubbleNode) => -(forceRadius(d) ** 2) * params.force.strength
        simulation.force('collision', fixedSlots ? null : collision.radius(collisionRadius))
        simulation.force('charge', fixedSlots ? null : charge.strength(repulsion))
        simulation.force('x', fixedSlots ? null : d3.forceX<BubbleNode>(d => d.targetX).strength(params.force.strength))
        simulation.force('y', fixedSlots ? null : d3.forceY<BubbleNode>(d => d.targetY).strength(params.force.strength))
        // A shared attraction preserves the offsets inside each moving cluster.
        simulation.force('slots', fixedSlots ? () => {
          for (const node of nodes) {
            node.vx = (node.vx ?? 0) + (node.targetX - node.x) * 0.12
            node.vy = (node.vy ?? 0) + (node.targetY - node.y) * 0.12
          }
        } : null)
        bubbles.update(nodes, () => {
          // D3 caches force radii. Refresh once per frame as the displayed size changes.
          if (radiusChanged && !fixedSlots && byId.size) {
            collision.radius(collisionRadius)
            charge.strength(repulsion)
          }
          radiusChanged = false
          groups.attr('transform', d => `translate(${d.x},${d.y})`)
        }, byId.size ? 0.75 : 1)
        for (const eventName of ['mouseover', 'mousemove', 'mouseout', 'click'] as const) {
          groups.on(eventName, (event, target) => context.eventTrigger$.next({ eventName, pluginName, layerName, target, event }))
        }
        return groups.call(bubbles.svgDrag())
      }),
      takeUntil(destroy$),
      shareReplay({ bufferSize: 1, refCount: true })
    )

    combineLatest({ groups: selection$, highlighted: context.seriesHighlight$, plugin: pluginParams$, params: layerParams$ })
      .pipe(takeUntil(destroy$))
      .subscribe(({ groups, highlighted, plugin, params }) => {
        const ids = new Set(highlighted.map(d => d.id))
        const opacity = (base: number) => (d: BubbleNode) =>
          !ids.size || ids.has(d.id) ? base : dimOpacity(base, plugin.styles.unhighlightedOpacity)
        highlightOpacity(groups.select('circle'), ids.size > 0, plugin.styles, opacity(1))
        highlightOpacity(groups.select('.bubble-label'), ids.size > 0, plugin.styles, opacity(params.labelOnly ? 1 : 0.8))
      })

    return () => {
      destroy$.next()
      root.selectAll('g.bubble').interrupt('radius')
      bubbles.destroy()
    }
  }
})
