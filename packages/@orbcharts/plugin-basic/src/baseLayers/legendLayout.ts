import type { Placement } from '../types'
import type { Layout } from '../types/PluginParams'

export function resolvePosition (placement: Placement) {
  const [edge, justify = 'center'] = placement.split('-') as ['top' | 'bottom' | 'left' | 'right', ('start' | 'end')?]
  return { edge, justify }
}

// 分類圖例和連續色條共用同一套定位。
export function legendPosition(placement: Placement, padding: number, { rootWidth, rootHeight }: Pick<Layout, 'rootWidth' | 'rootHeight'>,
  width: number, height: number) {
  const { edge, justify } = resolvePosition(placement)
  const horizontal = edge === 'top' || edge === 'bottom'
  const free = horizontal ? rootWidth - width : rootHeight - height
  const along = justify === 'start' ? padding : justify === 'end' ? free - padding : free / 2
  return {
    x: horizontal ? along : edge === 'left' ? padding : rootWidth - padding - width,
    y: !horizontal ? along : edge === 'top' ? padding : rootHeight - padding - height
  }
}

// 每行/欄的交叉軸尺寸取最大值，整張卡片用所有項目的外接範圍。
export function packLegend<T extends { width: number, height: number }>(items: T[], horizontal: boolean, limit: number, gap: number) {
  let along = 0
  let across = 0
  let lineSize = 0
  let width = 0
  let height = 0
  const placed = items.map(item => {
    const length = horizontal ? item.width : item.height
    const size = horizontal ? item.height : item.width
    if (along > 0 && along + length > limit) {
      along = 0
      across += lineSize + gap
      lineSize = 0
    }
    const x = horizontal ? along : across
    const y = horizontal ? across : along
    along += length + gap
    lineSize = Math.max(lineSize, size)
    width = Math.max(width, x + item.width)
    height = Math.max(height, y + item.height)
    return { ...item, x, y }
  })
  return { placed, width, height }
}
