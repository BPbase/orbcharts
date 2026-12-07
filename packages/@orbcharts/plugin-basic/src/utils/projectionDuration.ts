import type { GraphicStyles } from '../types'

/** Remember the previous projection per renderer to distinguish zoom/resize from data updates. */
export function createProjectionDuration() {
  let previous: number[] | undefined
  return (styles: GraphicStyles, projection: number[]) => {
    const last = previous
    const changed = last && projection.some((value, index) => value !== last[index])
    previous = projection
    return changed ? styles.viewportTransitionDuration : styles.transitionDuration
  }
}
