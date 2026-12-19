import type { BaseType, Selection } from 'd3'
import type { GraphicStyles } from '../types'

export function highlightOpacity<E extends BaseType, D>(
  selection: Selection<E, D, any, any>,
  active: boolean,
  styles: Pick<GraphicStyles, 'highlightEnterDuration' | 'highlightLeaveDuration'>,
  opacity: (this: E, datum: D) => number
) {
  const duration = active ? styles.highlightEnterDuration : styles.highlightLeaveDuration
  selection.interrupt('highlight')
  if (duration) selection.transition('highlight').duration(duration).style('opacity', opacity)
  else selection.style('opacity', opacity)
}
