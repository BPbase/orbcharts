/** Default chart motion durations, in milliseconds. */
export const DEFAULT_MOTION_DURATIONS = {
  transitionDuration: 500,
  viewportTransitionDuration: 100,
  highlightEnterDuration: 0,
  highlightLeaveDuration: 200
} as const

const milliseconds = {
  toBe: 'finite, non-negative milliseconds',
  test: (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0
}

export const MOTION_VALIDATOR_RULES = {
  transitionDuration: milliseconds,
  viewportTransitionDuration: milliseconds,
  highlightEnterDuration: milliseconds,
  highlightLeaveDuration: milliseconds
}

/** Run a cancellable cubic-in-out transition, including an immediate zero-duration path. */
export function createMotionClock() {
  let frame = 0
  function stop() {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
  }
  function start(duration: number, step: (progress: number) => void) {
    stop()
    if (!duration) {
      step(1)
      return
    }
    const startTime = performance.now()
    function tick(now: number) {
      const t = Math.max(0, Math.min(1, (now - startTime) / duration))
      frame = t < 1 ? requestAnimationFrame(tick) : 0
      step(t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
    }
    frame = requestAnimationFrame(tick)
    step(0)
  }
  return { start, stop }
}
