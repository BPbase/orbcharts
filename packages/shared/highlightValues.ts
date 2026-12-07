import { createMotionClock } from './motion'

/** Animate per-mark highlight attributes such as link opacity and intersection fill. */
export function createHighlightValues(draw: () => void) {
  let current = new Map<string, number>()
  let previous = new Map<string, number>()
  let progress = 1
  const clock = createMotionClock()
  return {
    beginFrame() { current.clear() },
    value(key: string, target: number) {
      const start = previous.get(key) ?? target
      const value = start + (target - start) * progress
      current.set(key, value)
      return value
    },
    update(duration: number) {
      previous = current
      current = new Map()
      clock.start(duration, t => {
        progress = t
        if (t === 1) previous.clear()
        draw()
      })
    },
    stop: clock.stop
  }
}
