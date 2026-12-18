import { dimOpacity } from '../../../../../shared/highlight'
import type { VennIntersectionDatum, VennSetCircleDatum } from './vennLayout'

type Circle = Pick<VennSetCircleDatum, 'id' | 'setName'>
type Intersection = Pick<VennIntersectionDatum, 'id' | 'sets'>

export function vennHighlight(
  circles: Circle[], intersections: Intersection[], ids: ReadonlySet<string>, limit: number
) {
  const names = new Set<string>()
  if (ids.size) {
    for (const c of circles) if (ids.has(c.id)) names.add(c.setName)
    for (const item of intersections) {
      if (ids.has(item.id)) for (const name of item.sets) names.add(name)
    }
  }
  const opacity = (name: string, base = 1) =>
    !names.size || names.has(name) ? base : dimOpacity(base, limit)
  return {
    opacity,
    fill(c: Circle, base: number) {
      if (!ids.has(c.id)) return opacity(c.setName, base)
      // Keep the existing boost without reducing a more opaque fill.
      return Math.max(base, Math.min(0.85, base + 0.15))
    },
    label(item: Intersection) {
      return !names.size || item.sets.every(name => names.has(name)) ? 0.9 : dimOpacity(0.9, limit)
    }
  }
}
