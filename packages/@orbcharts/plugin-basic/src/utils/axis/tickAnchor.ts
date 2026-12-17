import type { AxisPosition } from '../../types/PluginParams'

// Screen coordinates before the text rotation. The short mark is independent
// of the label, even when the local axes have been swapped or reflected.
export function tickAnchor(side: AxisPosition, padding: number) {
  return {
    textX: side === 'left' ? -padding : side === 'right' ? padding : 0,
    textY: side === 'top' ? -padding : side === 'bottom' ? padding : 0
  }
}
