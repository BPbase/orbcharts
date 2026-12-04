import { select } from 'd3'

/** 已投影至圖表座標的端點，適用於數值軸、時間軸及類別軸。 */
export interface ReferenceSegment {
  key: string
  x1: number
  y1: number
  x2: number
  y2: number
}

export function renderReferenceLines(root: SVGGElement, lines: ReferenceSegment[], style: {
  stroke: string, width: number, dash: string, label: string, fontSize: number
}) {
  const selection = select(root)
  selection.selectAll<SVGLineElement, ReferenceSegment>('line').data(lines, d => d.key).join('line')
    .attr('x1', d => d.x1).attr('y1', d => d.y1).attr('x2', d => d.x2).attr('y2', d => d.y2)
    .attr('stroke', style.stroke).attr('stroke-width', style.width).attr('stroke-dasharray', style.dash)
  selection.selectAll<SVGTextElement, ReferenceSegment>('text').data(style.label ? lines : [], d => d.key).join('text')
    .attr('x', d => Math.min(d.x1, d.x2) + 4)
    .attr('y', d => Math.min(d.y1, d.y2) + (Math.abs(d.x2 - d.x1) < 1 ? style.fontSize + 2 : -4))
    .attr('font-size', style.fontSize).attr('fill', style.stroke).text(style.label)
}
