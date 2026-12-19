import { POINT_RADIUS_INCREASE, highlightStrokeWidth } from '../../../../../shared/highlight'
import { createHighlightMotion } from '../../../../../shared/highlightMotion'
import type { GraphicStyles, HighlightSelection } from '../../types/PluginParams'

/** Both tree layouts share endpoint selection. Links never select other nodes. */
export function createTreeHighlight(redraw: () => void) {
  const nodes = createHighlightMotion(redraw)
  const direct = createHighlightMotion(redraw)
  function endpointOpacity(id: string, base: number) {
    // Default links are already fainter than the dimming limit. Keep hidden links hidden.
    return base > 0 ? nodes.getOpacity(id, base) + nodes.getEmphasis(id) * (1 - base) : 0
  }
  return {
    update({ ids, directId }: HighlightSelection, styles: GraphicStyles) {
      nodes.update([...ids], styles)
      direct.update(directId == null ? [] : [directId], styles, ids.size > 0)
    },
    nodeOpacity: (id: string) => nodes.getOpacity(id),
    linkOpacity: (source: string, target: string, base: number) =>
      Math.max(endpointOpacity(source, base), endpointOpacity(target, base)),
    radius: (id: string, base: number) => base > 0 ? base + direct.getEmphasis(id) * POINT_RADIUS_INCREASE : 0,
    strokeWidth: (id: string, base: number) => highlightStrokeWidth(base, direct.getEmphasis(id)),
    stop() {
      nodes.stop()
      direct.stop()
    }
  }
}
