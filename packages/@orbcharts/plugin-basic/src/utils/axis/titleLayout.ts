import type { AxisPosition, Padding } from '../../types/PluginParams'
import type { PositionedAxisTitleParams } from '../axisTitle'

type Position = Exclude<PositionedAxisTitleParams['titlePosition'], 'auto'>
type Box = Pick<DOMRect, 'x' | 'y' | 'width' | 'height'>

/** Move away from the partner axis, using physical left-to-right / top-to-bottom order. */
export function farTitlePosition(partner: AxisPosition): 'start' | 'end' {
  return partner === 'left' || partner === 'top' ? 'end' : 'start'
}

/** Resolve each field independently. Reversing a scale never changes physical ends. */
export function resolveAxisTitle(params: PositionedAxisTitleParams, side: AxisPosition,
  defaultPosition: Position) {
  const position = params.titlePosition === 'auto' ? defaultPosition : params.titlePosition
  const horizontal = side === 'top' || side === 'bottom'
  const center = position === 'center'
  const rotate = params.titleRotate !== 'auto' ? params.titleRotate
    : !center || horizontal ? 0 : side === 'left' ? -90 : 90
  const anchor = params.titleTextAnchor !== 'auto' ? params.titleTextAnchor
    : center ? 'middle' : horizontal && position === 'start' ? 'end' : 'start'
  return { side, horizontal, position, rotate, anchor, padding: params.titlePadding }
}

// Project all four corners about the text anchor, including non-centered anchors.
export function rotatedTitleBounds(box: Box, angle: number) {
  const radians = angle * Math.PI / 180
  // Exact right angles avoid rounding an integer gap up by a pixel in SVG.
  const cos = Number(Math.cos(radians).toFixed(12)), sin = Number(Math.sin(radians).toFixed(12))
  const { x, y, width, height } = box
  const left = x * cos - y * sin + Math.min(0, width * cos) + Math.min(0, -height * sin)
  const top = x * sin + y * cos + Math.min(0, width * sin) + Math.min(0, height * cos)
  return {
    left, top,
    right: left + Math.abs(width * cos) + Math.abs(height * sin),
    bottom: top + Math.abs(width * sin) + Math.abs(height * cos)
  }
}

/** Coordinates in the unscaled, unrotated panel. Leave space only on the relevant side. */
export function placeAxisTitle(style: ReturnType<typeof resolveAxisTitle>, box: Box,
  width: number, height: number, ticks: Padding, offset: [number, number]) {
  const { side, horizontal, position, rotate, padding } = style
  const bounds = rotatedTitleBounds(box, rotate)
  const center = position === 'center'
  const start = position === 'start'
  let x: number, y: number
  if (horizontal) {
    x = center ? width / 2 : start ? -ticks.left - padding : width + ticks.right + padding
    // Align the outer edge with the tick row. For an end title the gap
    // belongs along the axis, so changing it should not shift the row.
    const rowDepth = ticks[side] - (bounds.bottom - bounds.top)
    const depth = center ? ticks[side] + padding : rowDepth >= 0 ? rowDepth : padding
    y = side === 'top' ? -depth - bounds.bottom : height + depth - bounds.top
  } else if (center) {
    x = side === 'left' ? -ticks.left - padding - bounds.right : width + ticks.right + padding - bounds.left
    y = height / 2
  } else {
    x = side === 'left' ? 0 : width
    y = start ? -ticks.top - padding - bounds.bottom : height + ticks.bottom + padding - bounds.top
  }
  return { x: x + offset[0], y: y + offset[1] }
}

// Keep GridPlot's historical offset signs independent of the new physical
// title position. Vertical category axes never applied the second component.
export function gridTitleOffset(kind: 'category' | 'value', category: AxisPosition,
  value: AxisPosition, [dx, dy]: [number, number]): [number, number] {
  if (kind === 'category') {
    if (category === 'left' || category === 'right') return [category === 'left' ? -dx : dx, 0]
    return [dx, category === 'top' ? -dy : dy]
  }
  return [
    category === 'left' || value === 'right' ? -dx : dx,
    category === 'bottom' || value === 'top' ? -dy : dy
  ]
}
