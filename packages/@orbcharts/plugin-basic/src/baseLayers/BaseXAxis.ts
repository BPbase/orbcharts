import type { ScaleLinear } from 'd3'
import { type Observable } from 'rxjs'
import { createBaseXYAxis, type BaseXYAxisContext } from './BaseXYAxis'

interface BaseXAxisContext extends BaseXYAxisContext {
  position$: Observable<'top' | 'bottom'>
  xScale$: Observable<ScaleLinear<number, number>>
  transitionDuration$: Observable<number>
}

export function createBaseXAxis(context: BaseXAxisContext) {
  return createBaseXYAxis(context, 'x', context.position$, context.xScale$, context.transitionDuration$)
}
