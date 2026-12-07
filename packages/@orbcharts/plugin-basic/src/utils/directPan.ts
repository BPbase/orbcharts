import { easeLinear, type Axis, type NumberValue, type Selection } from 'd3'

// Track pointer-driven viewport updates across deferred RxJS renders, including the last
// mousemove before mouseup. Public zoom events and layer styles keep their existing shape.
export const directPanUpdates = new WeakSet<object>()
export const gridViewportUpdates = new WeakSet<object>()

export function isPanGesture (source?: MouseEvent | TouchEvent) {
  return source?.type === 'mousemove' || (source?.type === 'touchmove' && 'touches' in source && source.touches.length === 1)
}

// Subsequent layout/data updates can reuse the same domain and should animate normally.
export function trackPanDomain () {
  let previous: object | undefined
  return (domain: object, output: object) => {
    if (domain !== previous && directPanUpdates.has(domain)) directPanUpdates.add(output)
    previous = domain
  }
}

export function renderViewportAxis<D> (
  selection: Selection<SVGGElement, D, SVGGElement, any>,
  axis: Axis<NumberValue>,
  duration: number
) {
  if (directPanUpdates.has(axis.scale())) {
    selection.selectAll('*').interrupt()
    selection.interrupt().call(axis)
  } else {
    selection.transition().duration(duration).ease(easeLinear).call(axis)
  }
}
