import { createColorScale, resolveThemeColors } from '@orbcharts/core'
import type { ModelDatumMultivariate, Theme } from '@orbcharts/core'
import { binPanel } from './binPanel'

interface PanelInput {
  left: number
  top: number
  width: number
  height: number
  xScale: (x: number) => number
  yScale: (y: number) => number
  points: { x: number, y: number, datum: ModelDatumMultivariate & { panelBy?: 'series' | 'category' } }[]
}

export interface HexCell {
  x: number
  y: number
  target: ModelDatumMultivariate
  members: ModelDatumMultivariate[]
}

export interface HexPanel {
  left: number
  top: number
  width: number
  height: number
  path: string
  cells: HexCell[]
}

export function buildHexPanels (inputs: PanelInput[], radius: number, theme: Theme, locale: string, countLabel: string): HexPanel[] {
  const panels = inputs.map(({ left, top, width, height, points, xScale, yScale }) => {
    const projected = points.map(p => ({ x: xScale(p.x), y: yScale(p.y), datum: p.datum }))
    return { left, top, width, height, ...binPanel(projected, width, height, radius) }
  })
  let maxCount = 1
  for (const panel of panels) {
    for (const cell of panel.cells) maxCount = Math.max(maxCount, cell.members.length)
  }
  const color = createColorScale(resolveThemeColors(theme).sequential, [0, maxCount])
  const label = countLabel === 'auto'
    ? (locale.split('-')[0] === 'zh' ? '筆數' : 'Count')
    : countLabel
  return panels.map((panel, i) => ({
    ...panel,
    cells: panel.cells.map(({ x, y, members }, index) => {
      const count = members.length
      const first = members[0]
      const sameSeries = members.every(d => d.series === first.series)
      const byCategory = first.panelBy === 'category'
      const target: ModelDatumMultivariate = {
        modelType: 'multivariate', id: `hexbin-${i}-${x}-${y}`, index,
        series: sameSeries ? first.series : '', seriesIndex: sameSeries ? first.seriesIndex : -1,
        name: '', category: byCategory ? first.category : '', categoryIndex: byCategory ? first.categoryIndex : -1,
        value: count, color: color(count) ?? first.color,
        multivariate: [{ name: label, index: 0, value: count }], data: { count, members }
      }
      return { x, y, members, target }
    })
  }))
}
