import type { HighlightSelection, GraphicStyles } from '../types/PluginParams'
import { AREA_OPACITY_FACTOR, hasHighlightMember, highlightStrokeWidth } from '../../../../shared/highlight'
import { createHighlightMotion } from '../../../../shared/highlightMotion'

type Segment = readonly { id: string }[]

// Each disjoint path has its own first member. Never propagate the other
// members back to the plot's selected IDs.
export function createSegmentHighlight(redraw: () => void) {
  const motion = createHighlightMotion(redraw)
  let limit = 1
  return {
    update(segments: Segment[], state: HighlightSelection, styles: GraphicStyles) {
      limit = styles.unhighlightedOpacity
      const keys = segments.filter(s => hasHighlightMember(s, state.ids)).map(s => s[0].id)
      motion.update(keys, styles, state.ids.size > 0)
    },
    opacity(s: Segment, base = 1, selected = base) {
      const id = s[0]?.id
      return motion.getOpacity(id, base) + motion.getEmphasis(id) * (selected - base)
    },
    fill(s: Segment, base: number) {
      const id = s[0]?.id
      return motion.getOpacity(id, base) +
        motion.getEmphasis(id) * (Math.min(1, base * AREA_OPACITY_FACTOR) - base)
    },
    width: (s: Segment, base: number) => highlightStrokeWidth(base, motion.getEmphasis(s[0]?.id)),
    stops(s: Segment, [a, b]: [number, number]) {
      const id = s[0]?.id
      const emphasis = motion.getEmphasis(id)
      // Include the bend in min(x * factor, 1). Merely scaling the two
      // endpoints leaves the default gradient [1, 0] unchanged.
      const offsets = [0, 1]
      if (a !== b) {
        for (const value of [1 / AREA_OPACITY_FACTOR, limit]) {
          const t = (value - a) / (b - a)
          if (t > 0 && t < 1 && !offsets.includes(t)) offsets.push(t)
        }
        offsets.sort((x, y) => x - y)
      }
      return offsets.map(offset => {
        const base = a + (b - a) * offset
        const alpha = motion.getOpacity(id, base) + emphasis * (Math.min(1, base * AREA_OPACITY_FACTOR) - base)
        return { offset, alpha: Math.max(0, Math.min(1, alpha)) }
      })
    },
    stop: motion.stop
  }
}
