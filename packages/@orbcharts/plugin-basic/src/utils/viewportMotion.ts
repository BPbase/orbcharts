import { take, type Observable } from 'rxjs'
import { easeCubic, now, timer, type Timer, type Selection, select } from 'd3'
import type { ContainerPositionScaled, TransformData } from '../types'
import { directPanUpdates } from './directPan'

// Each axis keeps its own clock. Horizontal pointer events can arrive every frame
// while a change to the visible Y extent is still interpolating.
export function createViewportAxisMotion () {
  let scale = 1, translation = 0, unit = 1
  let fromScale = 1, fromTranslation = 0
  let targetScale = 1, targetTranslation = 0
  let start = 0, duration = 0

  function sample (now: number) {
    const t = duration ? Math.min(1, (now - start) / duration) : 1
    const eased = easeCubic(t)
    scale = t === 1 ? targetScale : fromScale + (targetScale - fromScale) * eased
    translation = t === 1 ? targetTranslation : fromTranslation + (targetTranslation - fromTranslation) * eased
    return t === 1
  }
  return {
    sample,
    get scale () { return scale },
    get translation () { return translation * unit },
    target (s: number, v: number, ms: number, now: number, size = 1) {
      // A new label width changes the plot size, but shouldn't retarget an
      // ongoing zoom. Interpolate the fraction and project into the current size.
      unit = size
      if (s === targetScale && v === targetTranslation && ms === duration) return
      sample(now)
      fromScale = scale
      fromTranslation = translation
      targetScale = s
      targetTranslation = v
      duration = ms
      start = now
    }
  }
}

export type ViewportTransform = TransformData & {
  relative?: { x: number, y: number, width: number, height: number }
}

export function createViewportMotion () {
  const x = createViewportAxisMotion()
  const y = createViewportAxisMotion()
  const matrix = new DOMMatrix()
  let initialized = false
  return {
    matrix,
    target (transform: ViewportTransform, duration: number, now: number) {
      if (!initialized) duration = 0
      initialized = true
      const { relative } = transform
      x.target(transform.scale[0], relative?.x ?? transform.translate[0], directPanUpdates.has(transform) ? 0 : duration, now, relative?.width)
      y.target(transform.scale[1], relative?.y ?? transform.translate[1], duration, now, relative?.height)
    },
    sample (now: number) {
      const xDone = x.sample(now)
      const yDone = y.sample(now)
      matrix.a = x.scale
      matrix.e = x.translation
      matrix.d = y.scale
      matrix.f = y.translation
      return xDone && yDone
    }
  }
}

export function createSvgViewportMotion (destroy$: Observable<unknown>) {
  const viewport = createViewportMotion()
  let clock: Timer | undefined
  destroy$.pipe(take(1)).subscribe(() => clock?.stop())
  return <D, P extends Element, PD>(group: Selection<SVGGElement, D, P, PD>, target: TransformData, duration: number, screenSpaceRadius = false) => {
    viewport.target(target, duration, now())
    const draw = () => {
      const done = viewport.sample(now())
      const m = viewport.matrix
      group.style('transform', m.toString())
      if (screenSpaceRadius && m.a && m.d) group.style('--orb-graphic-inverse', `scale(${1 / m.a}, ${1 / m.d})`)
      return done
    }
    clock?.stop()
    if (!draw()) clock = timer(() => {
      if (draw()) clock?.stop()
    })
  }
}

// A new series has no previous position. Apply its container immediately so
// only subsequent layout changes interpolate between two actual positions.
export function positionSeries<D, P extends Element, PD> (
  groups: Selection<SVGGElement, D, P, PD>, positions: ContainerPositionScaled[],
  duration: number, screenSpaceRadius = false
) {
  groups.each(function (_, i) {
    const position = positions[i] ?? positions[0]
    if (!position) return
    const [x, y] = position.translate
    const [sx, sy] = position.scale
    const transform = `translate(${x}, ${y}) scale(${sx}, ${sy})`
    const updateRadius = () => {
      const m = this.transform.baseVal.consolidate()?.matrix
      if (m?.a && m.d) this.style.setProperty('--orb-series-inverse', `scale(${1 / m.a}, ${1 / m.d})`)
    }
    if (!this.hasAttribute('transform') || !duration) {
      select(this).interrupt().attr('transform', transform)
      if (screenSpaceRadius) updateRadius()
    } else {
      const move = select(this).transition().duration(duration).attr('transform', transform)
      if (screenSpaceRadius) move.tween('counterScale', () => updateRadius)
    }
  })
}
