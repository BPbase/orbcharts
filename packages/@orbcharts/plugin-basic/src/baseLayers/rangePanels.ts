import type { ScaleLinear } from 'd3'
import type { ComputedDatumMultivariate } from '../types/ComputedData'
import type { ContainerPositionScaled, ContainerSize } from '../types'

export interface RangePanel extends ContainerSize {
  left: number
  top: number
  rows: ComputedDatumMultivariate[][]
  x: ScaleLinear<number, number>
  y: ScaleLinear<number, number>
}

// Scale the ranges, not the graphics. Widths, corner radii and one-pixel
// candle wicks must be computed in the final panel's CSS pixels.
export function rangePanels(rows: ComputedDatumMultivariate[][], slots: ContainerPositionScaled[],
  size: ContainerSize, x: RangePanel['x'], y: RangePanel['y']): RangePanel[] {
  const panels = slots.map(({ translate, scale }) => ({
    ...size, left: translate[0], top: translate[1],
    rows: [] as ComputedDatumMultivariate[][],
    x: x.copy().range(x.range().map(v => v * scale[0])),
    y: y.copy().range(y.range().map(v => v * scale[1]))
  }))
  // Visible rows are compacted. Use the original series index so hiding a
  // series never moves a later one into its slot.
  for (const series of rows) {
    if (series.length) panels[panels.length === 1 ? 0 : series[0].seriesIndex]?.rows.push(series)
  }
  return panels
}

export function inRangePanel(panel: RangePanel, x: number, y: number) {
  return x >= panel.left && x <= panel.left + panel.width && y >= panel.top && y <= panel.top + panel.height
}

// Projected marks stay in panel order throughout the transition. Clip once
// per panel, using the same local coordinates as SVG and pointer hit tests.
export function drawRangePanels<T extends { panel: RangePanel }>(ctx: CanvasRenderingContext2D,
  marks: T[], draw: (mark: T) => void) {
  let current: RangePanel | undefined
  for (const mark of marks) {
    if (mark.panel !== current) {
      if (current) ctx.restore()
      current = mark.panel
      ctx.save()
      ctx.translate(current.left, current.top)
      ctx.beginPath()
      ctx.rect(0, 0, current.width, current.height)
      ctx.clip()
    }
    draw(mark)
  }
  if (current) ctx.restore()
}
