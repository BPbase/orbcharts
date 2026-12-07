import { take, type Observable } from 'rxjs'
import { easeCubic, now, timer, type Timer, type Selection } from 'd3'
import type { TransformData } from '../types/Common'
import { directPanUpdates } from './directPan'

// Each axis keeps its own clock. Horizontal pointer events can arrive every frame
// while a change to the visible Y extent is still interpolating.
export function createViewportAxisMotion () {
  let scale = 1, translation = 0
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
    get translation () { return translation },
    target (s: number, v: number, ms: number, now: number) {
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

export function createViewportMotion () {
  const x = createViewportAxisMotion()
  const y = createViewportAxisMotion()
  const matrix = new DOMMatrix()
  return {
    matrix,
    target (transform: TransformData, duration: number, now: number) {
      x.target(transform.scale[0], transform.translate[0], directPanUpdates.has(transform) ? 0 : duration, now)
      y.target(transform.scale[1], transform.translate[1], duration, now)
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
