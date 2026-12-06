import { now, timer, type Timer } from 'd3'

export interface BarRect {
  id: string
  x: number
  y: number
  width: number
  height: number
  baseline: number
}

interface Motion<T> {
  from: T
  current: T
  target: T
  start: number
  end: number
  retargeted: boolean
}

// Both renderers use the last drawn rectangle when a layout changes mid-flight.
export function createBarTransition<T extends BarRect>(draw: (bars: T[]) => void, motions = new Map<string, Motion<T>>()) {
  let clock: Timer | undefined
  let ease: (time: number) => number
  const getCurrent = () => Array.from(motions.values(), m => m.current)
  function stop() {
    clock?.stop()
    clock = undefined
  }
  function frame() {
    const time = now()
    let active = false
    for (const m of motions.values()) {
      if (time >= m.end) {
        m.current = m.target
        continue
      }
      active = true
      const progress = Math.max(0, (time - m.start) / (m.end - m.start))
      // A fresh ease-in on every resize would keep the bar nearly stationary.
      const t = m.retargeted ? progress : ease(progress)
      const { from, target } = m
      m.current = { ...target,
        x: from.x + (target.x - from.x) * t, y: from.y + (target.y - from.y) * t,
        width: Math.max(0, from.width + (target.width - from.width) * t),
        height: Math.max(0, from.height + (target.height - from.height) * t) }
    }
    draw(getCurrent())
    if (!active) stop()
    else if (!clock) clock = timer(frame)
  }
  return {
    getCurrent, stop, snapshot: () => motions, redraw: () => draw(getCurrent()),
    update(targets: T[], options: { duration: number, ease: (t: number) => number, delay: (bar: T) => number }) {
      const time = now()
      ease = options.ease
      const next = new Map<string, Motion<T>>()
      for (const target of targets) {
        const prev = motions.get(target.id)
        const old = prev?.target
        if (prev && old && options.duration > 0 && old.x === target.x && old.y === target.y
          && old.width === target.width && old.height === target.height) {
          prev.target = target
          next.set(target.id, prev)
          continue
        }
        const height = Math.min(1, target.height)
        const from = prev?.current ?? { ...target, height, y: target.y < target.baseline ? target.baseline - height : target.baseline }
        const start = time + (prev || !options.duration ? 0 : options.delay(target))
        // Repeated resize reports may arrive every frame. Keep the running deadline.
        const retargeted = !!prev && options.duration > 0 && prev.end > time
        const end = retargeted ? prev.end : start + options.duration
        next.set(target.id, { from, current: from, target, start, end, retargeted })
      }
      motions = next
      frame()
    },
  }
}

// Parameter patches synchronously clean up and set up a layer on the same element.
// A real removal has no successor in that turn and discards the saved rectangles.
export function barTransitionForLayer<T extends BarRect>() {
  const handoffs = new WeakMap<Element, Map<string, Motion<T>>>()
  return (element: Element, draw: (bars: T[]) => void) => {
    const transition = createBarTransition(draw, handoffs.get(element))
    handoffs.delete(element)
    return {
      ...transition,
      stop() {
        transition.stop()
        const snapshot = transition.snapshot()
        handoffs.set(element, snapshot)
        queueMicrotask(() => {
          if (handoffs.get(element) === snapshot) handoffs.delete(element)
        })
      },
    }
  }
}

export interface SvgBar extends BarRect {
  node: SVGRectElement
  categoryIndex: number
}

const svgBarMotion = barTransitionForLayer<SvgBar>()

export function svgRectTransition(element: Element) {
  return svgBarMotion(element, bars => {
    for (const bar of bars) {
      bar.node.setAttribute('x', String(bar.x))
      bar.node.setAttribute('y', String(bar.y))
      bar.node.setAttribute('width', String(bar.width))
      bar.node.setAttribute('height', String(bar.height))
    }
  })
}
