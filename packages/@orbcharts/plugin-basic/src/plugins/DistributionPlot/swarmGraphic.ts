import { POINT_RADIUS_INCREASE, highlightStrokeWidth } from '../../../../../shared/highlight'
import { createHighlightMotion } from '../../../../../shared/highlightMotion'
import * as d3 from 'd3'
import { combineLatest, debounceTime, distinctUntilChanged, map, Subject, takeUntil } from 'rxjs'
import { defineLayer, prepareCanvasContext } from '@orbcharts/core'
import type { DefineMultiRendererLayerConfig, LayerSetupProps, ModelDatumMultivariate } from '@orbcharts/core'
import { bindCanvasHoverEvents, type CanvasHoverEventName } from '../../utils/canvasHoverEvents'
import { bubbleSimulation, createForceBubbles } from '../../utils/createForceBubbles'
import { getColor } from '../../utils/orbchartsUtils'
import { valueScale } from './graphics'
import { jitterFraction } from './statistics'
import type {
  DistributionData,
  DistributionPlotExtendContext as Context,
  DistributionPlotPluginParams as Plugin,
  Sample
} from './types'

export interface SwarmNode extends d3.SimulationNodeDatum {
  id: string
  datum: ModelDatumMultivariate
  value: number
  radius: number
  targetX: number
  targetY: number
  rowTop: number
  rowBottom: number
  color: string
  x: number
  y: number
}

/** 依指定維度計算每個樣本的半徑（面積縮放） */
export function resolveSwarmRadii (
  samples: readonly Sample[],
  radiusRange: [number, number],
  sizeDimension: 'auto' | 'none' | string | number
): Map<string, number> {
  const [minR, maxR] = [
    Math.max(1, Math.min(radiusRange[0], radiusRange[1])),
    Math.max(1, Math.max(radiusRange[0], radiusRange[1]))
  ]
  const midR = (minR + maxR) / 2
  const out = new Map<string, number>()
  if (!samples.length) return out
  if (sizeDimension === 'none' || minR === maxR) {
    for (const s of samples) out.set(s.datum.id, midR)
    return out
  }

  const rawValues: Array<{ id: string; sizeVal: number }> = []
  for (const s of samples) {
    let v: number | null | undefined
    const mv = s.datum.multivariate
    if (sizeDimension === 'auto') {
      v = mv.length >= 2 ? mv[1]?.value : s.value
    } else if (typeof sizeDimension === 'number') {
      v = mv[sizeDimension]?.value
    } else {
      v = mv.find(d => d.name === sizeDimension)?.value
    }
    const num = v != null && Number.isFinite(v) ? Math.abs(v) : Math.abs(s.value)
    rawValues.push({ id: s.datum.id, sizeVal: num })
  }

  const [lo, hi] = d3.extent(rawValues, d => d.sizeVal)
  if (lo == null || hi == null || lo === hi) {
    for (const item of rawValues) out.set(item.id, midR)
    return out
  }
  const rScale = d3.scaleSqrt().domain([lo, hi]).range([minR, maxR]).clamp(true)
  for (const item of rawValues) {
    out.set(item.id, rScale(item.sizeVal))
  }
  return out
}

/** 依數值軸建立初始蜂群節點（位置具決定性） */
export function buildSwarmNodes (
  data: DistributionData,
  width: number,
  height: number,
  getRadius: (sample: Sample) => number
): SwarmNode[] {
  if (!data.groups.length || width <= 0 || height <= 0) return []
  const scale = valueScale(data.domain, width)
  const rowH = height / data.groups.length
  const nodes: SwarmNode[] = []

  data.groups.forEach((group, rowIdx) => {
    const rowTop = rowIdx * rowH
    const rowBottom = (rowIdx + 1) * rowH
    const targetY = rowTop + rowH * 0.5
    for (const s of group.samples) {
      const r = Math.max(0.5, getRadius(s))
      const targetX = scale(s.value)
      nodes.push({
        id: s.datum.id,
        datum: s.datum,
        value: s.value,
        radius: r,
        targetX,
        targetY,
        rowTop,
        rowBottom,
        color: s.datum.color,
        x: targetX,
        y: targetY + jitterFraction(s.datum.id) * Math.min(4, rowH * 0.1)
      })
    }
  })

  return nodes
}

function clampNodes (nodes: SwarmNode[], width: number) {
  for (const n of nodes) {
    const r = n.radius
    const minY = n.rowTop + r + 1
    const maxY = n.rowBottom - r - 1
    if (minY < maxY) {
      n.y = Math.max(minY, Math.min(maxY, n.y))
    } else {
      n.y = n.targetY
    }
    const minX = r
    const maxX = Math.max(r, width - r)
    n.x = Math.max(minX, Math.min(maxX, n.x))
  }
}

/** 同步收斂一組蜂群節點（供單元測試與 transitionDuration === 0 決定性繪圖使用） */
export function settleSwarmNodes (
  nodes: SwarmNode[],
  width: number,
  collisionSpacing: number,
  ticks = 140
): SwarmNode[] {
  if (!nodes.length) return nodes
  const sim = bubbleSimulation<SwarmNode>(0.35, {
    x: d3.forceX<SwarmNode>(d => d.targetX).strength(0.95),
    y: d3.forceY<SwarmNode>(d => d.targetY).strength(0.22),
    collision: d3.forceCollide<SwarmNode>(d => d.radius + collisionSpacing).iterations(3)
  })
  sim.nodes(nodes).stop()
  for (let i = 0; i < ticks; i++) {
    sim.tick()
    clampNodes(nodes, width)
  }
  return nodes
}

export function swarmDistributionLayer<P extends object> (
  config: Omit<DefineMultiRendererLayerConfig<Context, Plugin, P>, 'setup'>,
  options: {
    getRadii: (data: DistributionData, params: P) => Map<string, number>
    getSpacing: (params: P) => number
  }
) {
  function setup (props: LayerSetupProps<'svg' | 'canvas', Context, Plugin, P>) {
    const { context } = props
    const destroy$ = new Subject<void>()
    const svg = 'svgG' in props ? d3.select(props.svgG).append('g') : undefined
    const canvas = 'canvas' in props ? props.canvas : undefined
    const bubbles = createForceBubbles<SwarmNode>('reheat')

    context.setSampleLayerActive(config.name, true)

    let currentNodes: SwarmNode[] = []
    let currentLayout = { left: 0, top: 0, width: 0, height: 0 }
    let currentSize = { width: 0, height: 0 }
    const motion = createHighlightMotion(() => draw())
    const direct = config.name === 'Beeswarm' ? createHighlightMotion(() => draw()) : undefined
    const emphasis = (n: SwarmNode) => direct?.getEmphasis(n.id) ?? 0
    let currentStrokeColor = '#ffffff'
    let renderedRadii = new Map<string, number>()

    const emit = (eventName: CanvasHoverEventName, node: SwarmNode, event: MouseEvent) => {
      context.eventTrigger$.next({
        pluginName: 'DistributionPlot',
        layerName: config.name,
        eventName,
        target: node.datum,
        event
      })
    }

    const draw = () => {
      const getOpacity = (n: SwarmNode) => motion.getOpacity(n.id)
      const baseRadius = (n: SwarmNode) => renderedRadii.get(n.id) ?? n.radius
      const getR = (n: SwarmNode) => baseRadius(n) + POINT_RADIUS_INCREASE * emphasis(n)
      const width = (n: SwarmNode) => highlightStrokeWidth(1, emphasis(n))

      if (svg) {
        svg.attr('transform', `translate(${currentLayout.left},${currentLayout.top})`)
        const circles = svg
          .selectAll<SVGCircleElement, SwarmNode>('circle')
          .data(currentNodes, d => d.id)
          .join('circle').attr('pointer-events', 'none')
        svg.selectAll<SVGEllipseElement, SwarmNode>('ellipse')
          .data(currentNodes, d => d.id)
          .join(enter => enter.append('ellipse').attr('fill', 'transparent').style('cursor', 'pointer')
            .on('mouseover mousemove mouseout click', (e: MouseEvent, d) => {
              e.stopPropagation()
              emit(e.type as CanvasHoverEventName, d, e)
            }))
          .attr('cx', d => d.x).attr('cy', d => d.y)
          .attr('rx', baseRadius).attr('ry', baseRadius)
          .attr('stroke', 'transparent').attr('stroke-width', 1)
        circles
          .attr('cx', d => d.x)
          .attr('cy', d => d.y)
          .attr('r', d => Math.max(0, getR(d)))
          .attr('fill', d => d.color)
          .attr('fill-opacity', d => getOpacity(d))
          .attr('stroke', currentStrokeColor)
          .attr('stroke-width', width)
          .attr('stroke-opacity', d => getOpacity(d))
      } else if (canvas) {
        const ctx = prepareCanvasContext(canvas, currentSize)
        if (!ctx) return
        ctx.save()
        ctx.translate(currentLayout.left, currentLayout.top)
        for (const n of currentNodes) {
          const r = Math.max(0, getR(n))
          if (r <= 0) continue
          ctx.beginPath()
          ctx.arc(n.x, n.y, r, 0, Math.PI * 2)
          ctx.globalAlpha = getOpacity(n)
          ctx.fillStyle = n.color
          ctx.fill()
          ctx.strokeStyle = currentStrokeColor
          ctx.lineWidth = width(n)
          ctx.stroke()
        }
        ctx.globalAlpha = 1
        ctx.restore()
      }
    }

    const pointer = canvas
      ? bindCanvasHoverEvents<SwarmNode>({
          canvas,
          emit,
          isSameTarget: (a, b) => a.id === b.id,
          stopPropagation: true,
          hitTest: (x, y) => {
            const lx = x - currentLayout.left
            const ly = y - currentLayout.top
            for (let i = currentNodes.length - 1; i >= 0; i--) {
              const n = currentNodes[i]
              const r = renderedRadii.get(n.id) ?? n.radius
              if (Math.hypot(lx - n.x, ly - n.y) <= r + 1.5) {
                return n
              }
            }
            return null
          }
        })
      : null

    // 資料或版面變更時重建力導向模擬
    combineLatest({
      data: context.distribution$,
      layout: context.graphicLayout$,
      layerParams: props.layerParams$,
      duration: props.pluginParams$.pipe(map(p => p.styles.transitionDuration), distinctUntilChanged()),
      theme: context.theme$,
      size: context.size$
    }).pipe(
      debounceTime(0),
      takeUntil(destroy$)
    ).subscribe(({ data, layout, layerParams, duration, theme, size }) => {
      currentLayout = layout
      currentSize = size
      currentStrokeColor = getColor('background', theme)

      const radiiMap = options.getRadii(data, layerParams)
      const spacing = Math.max(0, options.getSpacing(layerParams))
      const nodes = buildSwarmNodes(data, layout.width, layout.height, s => radiiMap.get(s.datum.id) ?? 4)
      currentNodes = nodes

      if (!nodes.length) {
        bubbles.destroy()
        renderedRadii.clear()
        draw()
        return
      }


      if (duration <= 0) {
        bubbles.destroy()
        settleSwarmNodes(nodes, layout.width, spacing)
        renderedRadii = new Map(nodes.map(n => [n.id, n.radius]))
        draw()
        return
      }

      // 動態模擬模式：使用 createForceBubbles
      bubbles.rebuild(() =>
        bubbleSimulation<SwarmNode>(0.35, {
          x: d3.forceX<SwarmNode>(d => d.targetX).strength(0.95),
          y: d3.forceY<SwarmNode>(d => d.targetY).strength(0.22),
          collision: d3.forceCollide<SwarmNode>(d => d.radius + spacing).iterations(3)
        })
      )
      bubbles.update(nodes, () => {
        clampNodes(nodes, layout.width)
        draw()
      }, 0.9)
      bubbles.animateRadii(nodes, n => n.radius, duration, 0, frames => {
        renderedRadii = new Map(frames.map(f => [f.node.id, f.radius]))
        draw()
      })
    })

    // Highlight 變更時只重繪不重啟物理模擬
    combineLatest({
      highlight: context.highlightState$,
      pluginParams: props.pluginParams$
    }).pipe(
      debounceTime(0),
      takeUntil(destroy$)
    ).subscribe(({ highlight, pluginParams }) => {
      motion.update([...highlight.ids], pluginParams.styles)
      direct?.update(highlight.directId == null ? [] : [highlight.directId], pluginParams.styles, highlight.ids.size > 0)
    })

    return () => {
      destroy$.next()
      motion.stop()
      direct?.stop()
      bubbles.destroy()
      pointer?.destroy()
      svg?.remove()
      context.setSampleLayerActive(config.name, false)
    }
  }

  return defineLayer<Context, Plugin, P>({
    ...config,
    setup: { svg: setup, canvas: setup }
  })
}
