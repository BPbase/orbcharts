import { createMotionClock } from './motion'

export interface HighlightStyles {
  unhighlightedOpacity: number
  highlightEnterDuration: number
  highlightLeaveDuration: number
}

/** Interpolate the dimming weight separately from each mark's base opacity. */
export function createHighlightMotion(redraw: () => void) {
  let ids = new Set<string>()
  let from = new Map<string, number>()
  let fromOther = 0
  let progress = 1
  let dimOpacity = 1
  const clock = createMotionClock()
  const weight = (id?: string) => {
    const previous = id === undefined ? fromOther : from.get(id) ?? fromOther
    const next = ids.size && (id === undefined || !ids.has(id)) ? 1 : 0
    return previous + (next - previous) * progress
  }
  return {
    update(keys: readonly string[], styles: HighlightStyles) {
      const next = new Set(keys)
      dimOpacity = styles.unhighlightedOpacity
      if (next.size === ids.size && keys.every(key => ids.has(key))) {
        redraw()
        return
      }
      const previous = new Map<string, number>()
      for (const key of new Set([...from.keys(), ...ids, ...next])) previous.set(key, weight(key))
      fromOther = weight()
      from = previous
      ids = next
      const duration = ids.size ? styles.highlightEnterDuration : styles.highlightLeaveDuration
      clock.start(duration, t => {
        progress = t
        if (t === 1) from.clear()
        redraw()
      })
    },
    getOpacity(id?: string, base = 1) {
      return base + (dimOpacity - base) * weight(id)
    },
    isOpacityUniform: () => !ids.size && progress === 1,
    stop: clock.stop
  }
}
