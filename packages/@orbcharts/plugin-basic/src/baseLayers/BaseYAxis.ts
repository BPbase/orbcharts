import type { ScaleLinear } from 'd3'
import { of, type Observable } from 'rxjs'
import { createBaseXYAxis, type BaseXYAxisContext } from './BaseXYAxis'

interface BaseYAxisContext extends BaseXYAxisContext {
  yScale$: Observable<ScaleLinear<number, number>>
  viewportDuration$: Observable<number>
}

export function createBaseYAxis(context: BaseYAxisContext) {
  return createBaseXYAxis(context, 'y', of('left'), context.yScale$, context.viewportDuration$)
}
