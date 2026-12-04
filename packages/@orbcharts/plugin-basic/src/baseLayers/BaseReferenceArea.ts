import { select } from 'd3'
import type { ReferenceSegment } from './BaseReferenceLine'

/** 以兩個對角座標繪製底色區間，軸的尺度與方向由呼叫端決定。 */
export function renderReferenceAreas(root: SVGGElement, regions: ReferenceSegment[], fill: string, opacity: number) {
  select(root).selectAll<SVGRectElement, ReferenceSegment>('rect').data(regions, r => r.key).join('rect')
    .attr('x', r => Math.min(r.x1, r.x2)).attr('y', r => Math.min(r.y1, r.y2))
    .attr('width', r => Math.abs(r.x2 - r.x1)).attr('height', r => Math.abs(r.y2 - r.y1))
    .attr('fill', fill).attr('fill-opacity', opacity)
}
