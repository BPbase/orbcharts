// Bundled into each renderer's package. A scene can replace all of its
// layout objects without changing the identity or start time of existing marks.
export function createMarkEnter(draw: () => void) {
  interface Entry {
    start: number
    duration: number
    ease: (t: number) => number
    alpha: number
  }
  let entries = new Map<string, Entry>()
  let frame: number | undefined

  function paint() {
    frame = undefined
    const now = performance.now()
    let active = false
    for (const entry of entries.values()) {
      if (entry.duration === 0) continue
      const t = (now - entry.start) / entry.duration
      if (t >= 1) {
        entry.alpha = 1
        entry.duration = 0
      } else {
        entry.alpha = Math.max(0, Math.min(1, entry.ease(t)))
        active = true
      }
    }
    draw()
    if (active) frame = requestAnimationFrame(paint)
  }

  function stop() {
    if (frame !== undefined) cancelAnimationFrame(frame)
    frame = undefined
  }

  return {
    alpha: (key: string) => entries.get(key)?.alpha ?? 1,
    update(keys: string[], duration: number, ease: (t: number) => number) {
      stop()
      const start = performance.now()
      const next = new Map<string, Entry>()
      for (const key of keys) {
        const previous = entries.get(key)
        next.set(key, previous && duration > 0 ? previous : {
          start, duration, ease, alpha: duration > 0 ? 0 : 1
        })
      }
      entries = next
      paint()
    },
    stop
  }
}
