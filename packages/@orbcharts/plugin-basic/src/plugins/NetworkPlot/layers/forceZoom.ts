import { easeCubic, timer, zoom, zoomIdentity, type Timer, type ZoomBehavior, type ZoomTransform } from 'd3'
import { take, takeUntil, type Observable } from 'rxjs'
import type { NetworkPlotPluginParams } from '../types'

/** Wheel steps interpolate the whole camera, keeping marks, edges and hit targets together. */
export function createForceZoom (params$: Observable<NetworkPlotPluginParams>, destroy$: Observable<unknown>) {
  let duration = 0
  let clock: Timer | undefined
  let behavior: ZoomBehavior<SVGElement, unknown> | undefined
  let current = zoomIdentity
  params$.pipe(takeUntil(destroy$)).subscribe(p => { duration = p.styles.viewportTransitionDuration })
  destroy$.pipe(take(1)).subscribe(() => {
    clock?.stop()
    behavior?.on('zoom', null)
  })
  return (enabled: boolean, draw: (transform: ZoomTransform) => void) => {
    clock?.stop()
    behavior?.on('zoom', null)
    behavior = zoom<SVGElement, unknown>().extent(function (): [[number, number], [number, number]] {
      // The chart SVG uses percentage dimensions. Reading SVGLength.value can
      // throw before layout resolves them, particularly during mount/unmount.
      const viewBox = this instanceof SVGSVGElement ? this.viewBox.baseVal : undefined
      return viewBox && viewBox.width && viewBox.height
        ? [[viewBox.x, viewBox.y], [viewBox.x + viewBox.width, viewBox.y + viewBox.height]]
        : [[0, 0], [this.clientWidth, this.clientHeight]]
    })
    if (!enabled) return behavior
    const filter = behavior.filter()
    return behavior.filter(function (event, datum) {
      if (!filter.call(this, event, datum)) return false
      if (event.type === 'mousedown' || event.type === 'touchstart') {
        clock?.stop()
        // D3 computes the drag anchor from __zoom immediately after the filter.
        Object.assign(this, { __zoom: current })
      }
      return true
    }).on('zoom', event => {
      clock?.stop()
      const target: ZoomTransform = event.transform
      if (event.sourceEvent?.type !== 'wheel' || !duration) {
        current = target
        draw(current)
        return
      }
      const from = current, ms = duration
      clock = timer(elapsed => {
        const t = easeCubic(Math.min(1, elapsed / ms))
        current = t === 1 ? target : zoomIdentity.translate(from.x + (target.x - from.x) * t, from.y + (target.y - from.y) * t)
          .scale(from.k + (target.k - from.k) * t)
        draw(current)
        if (t === 1) clock?.stop()
      })
    })
  }
}
