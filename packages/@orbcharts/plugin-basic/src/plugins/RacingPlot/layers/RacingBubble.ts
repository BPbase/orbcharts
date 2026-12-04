import * as d3 from 'd3'
import { combineLatest, debounceTime, Subject, takeUntil } from 'rxjs'
import { defineLayer, prepareCanvasContext, validateObject } from '@orbcharts/core'
import type { LayerSetupProps, Theme } from '@orbcharts/core'
import type { RacingPlotExtendContext as Context, RacingPlotPluginParams as Plugin, RacingPlotRacingBubbleParams } from '../types'
import type { ComputedDatumGrid } from '../../../types/ComputedData'
import { DEFAULT_RACING_PLOT_RACING_BUBBLE_PARAMS } from '../defaults'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import { createForceBubbles, bubbleSimulation } from '../../../utils/createForceBubbles'
import { bindCanvasHoverEvents, type CanvasHoverEventName } from '../../../utils/canvasHoverEvents'
import { getDatumColor, createClassName } from '../../../utils/orbchartsUtils'
import { fitLabelFontSize } from '../../../utils/bubbleLabel'
import { calcRacingBubbleRadiusScale, calcFrameBubbles } from '../racingBubbles'

const pluginName = 'RacingPlot'
const layerName = 'RacingBubble'
// 換幀時重新聚集的溫度（第一次繪製時為 1）
const FRAME_ALPHA = 0.3

interface RacingNode extends d3.SimulationNodeDatum {
  // series 名稱（跨幀保留同一個泡泡）
  id: string
  datum: ComputedDatumGrid
  r: number
  label: string
  fontSize: number
  color: string
  labelColor: string
  opacity: number
}

/**
 * 競賽泡泡：每個 series 一個泡泡，面積依目前這一幀的數值；換幀時半徑以動畫變化（styles.transitionDuration），
 * 並以力導向（forceCollide、forceX / forceY 拉向中心）重新聚集。比例尺以加總最大的那一幀為準，數值成長時泡泡逐幀變大。
 * svg 與 canvas 版共用同一個模擬、半徑動畫、文字大小與事件
 */
export const RacingBubble = defineLayer<Context, Plugin, RacingPlotRacingBubbleParams>({
  name: layerName,
  defaultParams: DEFAULT_RACING_PLOT_RACING_BUBBLE_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC,
  initShow: false,
  validator: params => {
    const result = validateObject(params, {
      force: { toBeTypes: ['object'] },
      bubbleLabel: { toBeTypes: ['object'] }
    })
    if (result.status === 'error') return result
    if (params.force) {
      const forceResult = validateObject(params.force, {
        strength: { toBeTypes: ['number'] },
        velocityDecay: { toBeTypes: ['number'] },
        collisionSpacing: { toBeTypes: ['number'] }
      })
      if (forceResult.status === 'error') return forceResult
    }
    if (params.bubbleLabel) {
      return validateObject(params.bubbleLabel, {
        labelFn: { toBeTypes: ['Function'] },
        colorType: { toBeOption: 'ColorType' },
        fillRate: { toBeTypes: ['number'] }
      })
    }
    return result
  },
  setup: { svg: setup, canvas: setup }
})

function setup (props: LayerSetupProps<'svg' | 'canvas', Context, Plugin, RacingPlotRacingBubbleParams>) {
  const { context } = props
  const svg = 'svgG' in props ? d3.select(props.svgG).append('g') : null
  const canvas = 'canvas' in props ? props.canvas : null
  const destroy$ = new Subject<void>()
  const bubbleClassName = createClassName(pluginName, layerName, 'bubble')
  const bubbles = createForceBubbles<RacingNode>('reheat')

  let size = { width: 0, height: 0 }
  let nodes: RacingNode[] = []
  // 繪製用的半徑（含換幀、進出場動畫）
  let radii = new Map<string, number>()
  // 依 series 保留泡泡的位置與狀態
  const nodeMap = new Map<string, RacingNode>()
  // 繪製中的泡泡（含退場中的）
  let drawNodes: RacingNode[] = []

  const emit = (eventName: CanvasHoverEventName, node: RacingNode, event: MouseEvent) => {
    context.eventTrigger$.next({ eventName, pluginName, layerName, target: node.datum, event })
  }

  function draw () {
    if (svg) {
      const groups = svg.selectAll<SVGGElement, RacingNode>(`g.${bubbleClassName}`)
        .data(drawNodes, d => d.id)
        .join(enter => {
          const g = enter.append('g').classed(bubbleClassName, true).style('cursor', 'pointer')
          g.append('circle')
          g.append('text').attr('text-anchor', 'middle').attr('dominant-baseline', 'central')
            .attr('font-family', 'sans-serif').style('pointer-events', 'none')
          return g
        })
        .attr('transform', d => `translate(${d.x ?? 0},${d.y ?? 0})`)
        .attr('opacity', d => d.opacity)
      groups.select('circle').attr('r', d => radii.get(d.id) ?? 0).attr('fill', d => d.color)
      groups.select('text')
        .text(d => d.fontSize ? d.label : '')
        .attr('font-size', d => d.fontSize * ((radii.get(d.id) ?? 0) / (d.r || 1)))
        .attr('fill', d => d.labelColor)
      groups.on('mouseover mousemove mouseout click', (event: MouseEvent, d) => emit(event.type as CanvasHoverEventName, d, event))
    } else if (canvas) {
      const ctx = prepareCanvasContext(canvas, size)
      if (!ctx) return
      for (const d of drawNodes) {
        const radius = radii.get(d.id) ?? 0
        if (radius <= 0) continue
        ctx.save()
        ctx.globalAlpha = d.opacity
        ctx.translate(d.x ?? 0, d.y ?? 0)
        ctx.beginPath()
        ctx.arc(0, 0, radius, 0, Math.PI * 2)
        ctx.fillStyle = d.color
        ctx.fill()
        if (d.fontSize) {
          // 文字隨半徑動畫等比例縮放（同 svg 版）
          ctx.font = `${d.fontSize * (radius / (d.r || 1))}px sans-serif`
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillStyle = d.labelColor
          ctx.fillText(d.label, 0, 0)
        }
        ctx.restore()
      }
    }
  }

  const events = canvas && bindCanvasHoverEvents<RacingNode>({
    canvas, emit, isSameTarget: (a, b) => a.id === b.id,
    // 由後往前找（後畫的在上層）
    hitTest: (x, y) => drawNodes.slice().reverse()
      .find(d => Math.hypot(x - (d.x ?? 0), y - (d.y ?? 0)) <= (radii.get(d.id) ?? 0)) ?? null
  })

  combineLatest({
    visibleData: context.visibleComputedData$,
    frameIndex: context.currentFrameIndex$,
    layout: context.layout$,
    params: props.layerParams$,
    plugin: props.pluginParams$,
    size: context.size$,
    theme: context.theme$
  }).pipe(
    debounceTime(0),
    takeUntil(destroy$)
  ).subscribe(({ visibleData, frameIndex, layout, params, plugin, size: _size, theme }) => {
    size = _size
    const cx = layout.left + layout.width / 2
    const cy = layout.top + layout.height / 2
    const radiusOf = calcRacingBubbleRadiusScale(visibleData, Math.min(layout.width, layout.height) / 2)
    const isFirst = nodeMap.size === 0
    const activeIds = new Set<string>()
    nodes = calcFrameBubbles(visibleData, frameIndex).map(({ id, datum }) => {
      activeIds.add(id)
      const r = radiusOf(datum.value)
      const label = params.bubbleLabel.labelFn(datum)
      const existing = nodeMap.get(id)
      // 新的泡泡從中心附近的隨機位置開始
      const node: RacingNode = existing ?? {
        id,
        x: cx + (Math.random() - 0.5) * layout.width * 0.5,
        y: cy + (Math.random() - 0.5) * layout.height * 0.5,
        opacity: 1
      } as RacingNode
      Object.assign(node, {
        datum,
        r,
        label,
        fontSize: fitLabelFontSize(label, r, params.bubbleLabel.fillRate),
        color: datum.color,
        labelColor: getDatumColor({ datum, colorType: params.bubbleLabel.colorType, theme: theme as Theme })
      })
      nodeMap.set(id, node)
      return node
    })
    // 退場的泡泡縮小到 0 後移除
    const exiting = Array.from(nodeMap.values()).filter(node => !activeIds.has(node.id))
    exiting.forEach(node => nodeMap.delete(node.id))
    drawNodes = [...nodes, ...exiting]

    const duration = plugin.styles.transitionDuration
    bubbles.rebuild(() => bubbleSimulation(params.force.velocityDecay, {
      collision: d3.forceCollide<RacingNode>().radius(d => d.r + params.force.collisionSpacing),
      x: d3.forceX<RacingNode>(cx).strength(params.force.strength),
      y: d3.forceY<RacingNode>(cy).strength(params.force.strength)
    } as any))
    bubbles.animateRadii(nodes, d => d.r, duration, duration, frames => {
      radii = new Map(frames.map(({ node, radius }) => [node.id, radius]))
      drawNodes = frames.map(frame => frame.node)
      draw()
    })
    bubbles.update(nodes, draw, isFirst ? 1 : FRAME_ALPHA)
  })

  // highlight：未 highlight 的泡泡降低透明度（同一個 series 的泡泡跨幀都算）
  combineLatest({
    highlight: context.gridHighlight$,
    plugin: props.pluginParams$
  }).pipe(
    debounceTime(0),
    takeUntil(destroy$)
  ).subscribe(({ highlight, plugin }) => {
    const ids = new Set(highlight.map(d => d.id))
    const series = new Set(highlight.map(d => d.series))
    nodeMap.forEach(node => {
      const isHighlighted = !ids.size || ids.has(node.datum.id) || (plugin.styles.highlightTarget === 'series' && series.has(node.id))
      node.opacity = isHighlighted ? 1 : plugin.styles.unhighlightedOpacity
    })
    draw()
  })

  return () => {
    destroy$.next()
    bubbles.destroy()
    events?.destroy()
    svg?.remove()
  }
}
