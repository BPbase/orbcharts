import { dimOpacity } from './highlight'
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
  let limit = 1
  let active = false
  const clock = createMotionClock()
  const weight = (id?: string) => {
    const previous = id === undefined ? fromOther : from.get(id) ?? fromOther
    const next = active && (id === undefined || !ids.has(id)) ? 1 : 0
    return previous + (next - previous) * progress
  }
  return {
    update(keys: readonly string[], styles: HighlightStyles, enabled = keys.length > 0) {
      const next = new Set(keys)
      limit = styles.unhighlightedOpacity
      if (enabled === active && next.size === ids.size && keys.every(key => ids.has(key))) {
        redraw()
        return
      }
      const previous = new Map<string, number>()
      for (const key of new Set([...from.keys(), ...ids, ...next])) previous.set(key, weight(key))
      fromOther = weight()
      from = previous
      ids = next
      active = enabled
      const duration = active ? styles.highlightEnterDuration : styles.highlightLeaveDuration
      clock.start(duration, t => {
        progress = t
        if (t === 1) from.clear()
        redraw()
      })
    },
    getOpacity(id?: string, base = 1) {
      return base + (dimOpacity(base, limit) - base) * weight(id)
    },
    // An inactive and a selected mark are both undimmed. Subtract the
    // mark's dimming weight from the background's to isolate emphasis.
    getEmphasis(id: string | undefined) {
      return weight() - weight(id)
    },
    isOpacityUniform: () => !active && progress === 1,
    stop: clock.stop
  }
}
