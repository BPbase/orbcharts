import { expect, it } from 'vitest'
import { createViewportAxisMotion } from '../utils/viewportMotion'

it('keeps the Y clock when horizontal dragging repeats its target', () => {
  const x = createViewportAxisMotion()
  const y = createViewportAxisMotion()
  y.target(2, 100, 500, 0)
  for (const now of [100, 200, 250, 400, 500]) {
    x.target(1, now, 0, now)
    y.target(2, 100, 500, now)
    expect(x.sample(now)).toBe(true)
    expect(x.translation).toBe(now)
    expect(y.sample(now)).toBe(now === 500)
    if (now === 250) expect(y.translation).toBe(50)
  }
  expect(y.scale).toBe(2)
  expect(y.translation).toBe(100)
})

it('retargets from the current frame and supports zero duration', () => {
  const axis = createViewportAxisMotion()
  axis.target(3, 100, 100, 0)
  axis.target(1, 10, 100, 50)
  axis.sample(50)
  expect([axis.scale, axis.translation]).toEqual([2, 50])
  axis.sample(100)
  expect([axis.scale, axis.translation]).toEqual([1.5, 30])
  axis.target(1, 10, 0, 100)
  expect(axis.sample(100)).toBe(true)
  expect([axis.scale, axis.translation]).toEqual([1, 10])
})
