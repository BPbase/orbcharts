import type { Container, ContainerPosition, ContainerPositionScaled, Layout } from '../../types/PluginParams'

// Keep each track at least one pixel wide when possible. Inverse transforms
// must also be finite while a chart is temporarily collapsed.
export function panelTrack(length: number, count: number, requestedGap: number) {
  const gap = count > 1 ? Math.min(requestedGap, Math.max(0, length - count) / (count - 1)) : 0
  const size = (length - gap * (count - 1)) / count
  return { gap, size, scale: length > 0 ? size / length : 1 / count }
}

export function panelDimensions(container: Container, amount: number) {
  if (container.columns * container.rows >= amount) return { rows: container.rows, columns: container.columns }
  const rows = Math.max(1, Math.floor(Math.sqrt(amount)))
  return { rows, columns: Math.ceil(amount / rows) }
}

function tracks(layout: Layout, container: Container, amount: number) {
  const { rows, columns } = panelDimensions(container, amount)
  const { columnGap, rowGap } = container
  return {
    columns,
    x: panelTrack(layout.width, columns, columnGap === 'auto' ? layout.left + layout.right : columnGap),
    y: panelTrack(layout.height, rows, rowGap === 'auto' ? layout.top + layout.bottom : rowGap)
  }
}

// Both renderers use exactly the same slots, including unoccupied columns.
export function panelLayouts(layout: Layout, container: Container, amount: number) {
  if (!amount) return []
  const { columns, x, y } = tracks(layout, container, amount)
  return Array.from({ length: amount }, (_, slotIndex) => {
    const columnIndex = slotIndex % columns
    const rowIndex = Math.floor(slotIndex / columns)
    const startX = columnIndex * (x.size + x.gap)
    const startY = rowIndex * (y.size + y.gap)
    const slot = { slotIndex, rowIndex, columnIndex }
    const box: ContainerPosition = {
      ...slot, startX, startY, width: x.size, height: y.size,
      centerX: startX + x.size / 2, centerY: startY + y.size / 2
    }
    const transform: ContainerPositionScaled = {
      ...slot, translate: [startX, startY], scale: [x.scale, y.scale]
    }
    return { box, transform }
  })
}

export function calcContainerPosition(layout: Layout, container: Container, amount: number) {
  return panelLayouts(layout, container, amount).map(p => p.box)
}

export function calcContainerPositionScaled(layout: Layout, container: Container, amount: number) {
  return panelLayouts(layout, container, amount).map(p => p.transform)
}

export function panelHeaderHeight(fontSize: number, height: number) {
  return Math.min(height, fontSize * 2)
}

/** Project a pointer onto the category axis of the actual panel, including
 * explicit gutters, unused grid cells and horizontal charts. */
export function panelAxisPosition(point: number, dim: 0 | 1, length: number, slots: ContainerPositionScaled[]) {
  const cell = slots.find(slot => point >= slot.translate[dim] &&
    point <= slot.translate[dim] + length * slot.scale[dim])
  return cell ? (point - cell.translate[dim]) / cell.scale[dim] : point
}

/** Panels in root coordinates for axis alignment, guides and zoom gestures. */
export function panelAreas(area: { x: number, y: number, width: number, height: number },
  positions?: ContainerPositionScaled[]) {
  return positions?.map(({ translate, scale }) => ({
    x: area.x + translate[0], y: area.y + translate[1],
    width: area.width * scale[0], height: area.height * scale[1]
  })) ?? [area]
}

export function panelAt(areas: ReturnType<typeof panelAreas>, x: number, y: number) {
  return areas.find(area => area.width > 0 && area.height > 0 &&
    x >= area.x && x <= area.x + area.width && y >= area.y && y <= area.y + area.height)
}

/** Preserve the same visible domain when a gesture starts in a different panel. */
export function rebaseZoomOffset(offset: number, k: number, previous: number[], next: number[]) {
  const ratio = (next[1] - next[0]) / (previous[1] - previous[0])
  return (offset - (1 - k) * previous[0]) * ratio + (1 - k) * next[0]
}
