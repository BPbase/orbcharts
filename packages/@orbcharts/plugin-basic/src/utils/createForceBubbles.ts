import * as d3 from 'd3'

type Simulation<N extends d3.SimulationNodeDatum> = d3.Simulation<N, undefined>
type BubbleNode = d3.SimulationNodeDatum & { id: string }
type DragPhase = 'start' | 'drag' | 'end'

/** 力的註冊順序會影響每次 tick 的結果，由版面決定碰撞與其他力的順序。 */
export function bubbleSimulation<N extends d3.SimulationNodeDatum = d3.SimulationNodeDatum> (
  velocityDecay: number,
  forces: Record<string, d3.Force<N, undefined>> & { collision: d3.ForceCollide<N> },
  alphaDecay?: number
): Simulation<N> {
  const simulation = d3.forceSimulation<N>().velocityDecay(velocityDecay)
  if (alphaDecay !== undefined) simulation.alphaDecay(alphaDecay)
  for (const [name, force] of Object.entries(forces)) simulation.force(name, force)
  return simulation
}

interface BubbleFrame<N> {
  node: N
  radius: number
}

/**
 * 每個 Layer setup 持有自己的模擬。SVG 與 Canvas 以同一個 tick / 半徑回呼繪製，
 * 座標變換、邊線與文字交由各 Layer 處理。
 * reheat 沿用 PartitionPlot 拖曳前後重新升溫的手感，hold 在 NetworkPlot 拖曳期間維持溫度。
 */
export function createForceBubbles<N extends BubbleNode> (dragMode: 'reheat' | 'hold') {
  let simulation: Simulation<N> | undefined
  const dragging = new Set<N>()
  let frames = new Map<string, BubbleFrame<N>>()
  let timer: d3.Timer | undefined

  function stopSimulation () {
    simulation?.on('tick', null).stop()
    simulation = undefined
  }

  function release (node: N) {
    node.fx = null
    node.fy = null
    dragging.delete(node)
  }

  function drag (phase: DragPhase, node: N, active: number, x: number, y: number) {
    if (!simulation) return
    if (phase === 'start') {
      dragging.add(node)
      if (!active) {
        if (dragMode === 'hold') simulation.alphaTarget(0.3).restart()
        else simulation.alpha(1).restart()
      }
    } else if (!dragging.has(node)) {
      return
    }
    if (phase === 'end') {
      release(node)
      if (dragMode === 'reheat') simulation.alpha(1).restart()
      else if (!dragging.size) simulation.alphaTarget(0)
      return
    }
    if (phase === 'drag' && dragMode === 'reheat' && !active) simulation.alphaTarget(0)
    node.fx = x
    node.fy = y
  }

  return {
    rebuild (create: () => Simulation<N>) {
      stopSimulation()
      simulation = create()
      return simulation
    },
    update (nodes: N[], tick: () => void, alpha: number, configure?: (sim: Simulation<N>) => void) {
      if (!simulation) return
      dragging.forEach(node => {
        if (!nodes.includes(node)) release(node)
      })
      if (dragMode === 'hold') simulation.alphaTarget(dragging.size ? 0.3 : 0)
      simulation.nodes(nodes).on('tick', tick)
      configure?.(simulation)
      simulation.alpha(alpha).restart()
    },
    drag,
    svgDrag (onPhase?: (phase: DragPhase) => void) {
      return d3.drag<SVGGElement, N>()
        .on('start', (event, node) => {
          drag('start', node, event.active, node.x ?? event.x, node.y ?? event.y)
          onPhase?.('start')
        })
        .on('drag', (event, node) => {
          drag('drag', node, event.active, event.x, event.y)
          onPhase?.('drag')
        })
        .on('end', (event, node) => {
          drag('end', node, event.active, event.x, event.y)
          onPhase?.('end')
        })
    },
    /** 依 id 從目前半徑接續進出場。exitDuration 為 0 時立即移除，退出中的節點只供繪製。 */
    animateRadii (nodes: N[], radius: (node: N) => number, duration: number, exitDuration: number,
      draw: (frames: BubbleFrame<N>[]) => void) {
      timer?.stop()
      const transitions = nodes.map(node => ({
        node, from: frames.get(node.id)?.radius ?? 0, to: radius(node), duration, exiting: false
      }))
      if (exitDuration > 0) {
        const activeIds = new Set(nodes.map(node => node.id))
        frames.forEach(({ node, radius: from }) => {
          if (!activeIds.has(node.id)) transitions.push({ node, from, to: 0, duration: exitDuration, exiting: true })
        })
      }
      function frame (elapsed: number) {
        frames.clear()
        let running = false
        for (const item of transitions) {
          const t = item.duration > 0 && item.from !== item.to ? Math.min(1, elapsed / item.duration) : 1
          if (t < 1) running = true
          if (!item.exiting || t < 1) {
            frames.set(item.node.id, { node: item.node, radius: item.from + (item.to - item.from) * d3.easeCubic(t) })
          }
        }
        draw(Array.from(frames.values()))
        return running
      }
      if (frame(0)) {
        const animation = d3.timer(elapsed => {
          if (!frame(elapsed)) animation.stop()
        })
        timer = animation
      }
    },
    destroy () {
      stopSimulation()
      dragging.forEach(release)
      timer?.stop()
      frames.clear()
    }
  }
}
