import type { Selection } from 'd3'
import { POINT_RADIUS_INCREASE, highlightStrokeWidth } from '../../../../../../shared/highlight'
import type { NetworkHighlight } from '../types'
import { highlightOpacity } from '../../../utils/highlightOpacity'
import { nodeOpacity, edgeOpacity, highlightDuration } from '../networkHighlight'

export function highlightPointSize<D extends { id: string }>(
  points: Selection<SVGCircleElement, D, any, any>,
  state: NetworkHighlight,
  radius: number,
  strokeWidth: number
) {
  const emphasis = (d: D) => Number(d.id === state.directNode?.id)
  const r = (d: D) => radius + POINT_RADIUS_INCREASE * emphasis(d)
  function width(this: SVGCircleElement, d: D) {
    const base = this.dataset.strokeWidth == null ? strokeWidth : Number(this.dataset.strokeWidth)
    return highlightStrokeWidth(base, emphasis(d))
  }
  const duration = highlightDuration(state)
  points.interrupt('highlight-size')
  if (duration) points.transition('highlight-size').duration(duration).attr('r', r).attr('stroke-width', width)
  else points.attr('r', r).attr('stroke-width', width)
}

// 每次 styleFn 重算後記錄原始值，避免把動畫中的透明度當成下次的起點樣式。
export function rememberOpacity(this: SVGElement) {
  this.dataset.opacity = this.style.opacity || '1'
}

export function highlightForce<N extends { id: string }, E extends { id: string }>(
  nodes: Selection<SVGGElement, N, any, any>,
  edges: Selection<SVGGElement, E, any, any>,
  state: NetworkHighlight
) {
  const { active, styles } = state
  highlightOpacity(nodes.select<SVGCircleElement>('circle:not(.hit)'), active, styles, function (d) {
    return nodeOpacity(state, d.id, Number(this.dataset.opacity))
  })
  highlightOpacity(nodes.select<SVGTextElement>('text'), active, styles, function (d) {
    return nodeOpacity(state, d.id, Number(this.dataset.opacity ?? 1))
  })
  highlightOpacity(edges.select<SVGPathElement>('path'), active, styles, function (d) {
    return edgeOpacity(state, d.id, Number(this.dataset.opacity))
  })
  highlightOpacity(edges.select<SVGTextElement>('text'), active, styles, function (d) {
    return edgeOpacity(state, d.id, Number(this.dataset.opacity), 0)
  })
}
