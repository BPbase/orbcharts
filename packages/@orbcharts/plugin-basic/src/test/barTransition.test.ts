import { beforeEach, describe, expect, it, vi } from 'vitest'

const clock = vi.hoisted(() => ({ time: 100, tick: () => {} }))
vi.mock('d3', () => ({
  now: () => clock.time,
  timer: (tick: () => void) => { clock.tick = tick; return { stop: () => {} } },
}))
import { barTransitionForLayer, createBarTransition } from '../utils/barTransition'

const rect = { id: 'A', x: 0, y: 0, width: 20, height: 50, baseline: 50 }
const options = { duration: 100, ease: (t: number) => t, delay: () => 0 }

describe('bar animation', () => {
  beforeEach(() => { clock.time = 100 })
  it('retargets from the last drawn rectangle without postponing its deadline', () => {
    const motion = createBarTransition<typeof rect>(() => {})
    motion.update([rect], { ...options, duration: 0 })
    const next = { ...rect, x: 20, y: 10, width: 100, height: 70 }
    motion.update([next], { ...options, delay: () => 80 })
    clock.time = 150
    clock.tick()
    expect(motion.getCurrent()[0]).toMatchObject({ x: 10, y: 5, width: 60, height: 60 })
    // An equivalent target keeps its original easing and schedule.
    motion.update([{ ...next }], options)
    clock.time = 160
    clock.tick()
    const before = motion.getCurrent()[0]
    expect(before.width).toBe(68)
    const final = { ...next, width: 130, height: 90 }
    motion.update([final], { ...options, ease: t => t ** 3 })
    expect(motion.getCurrent()[0].width).toBe(before.width)
    expect(motion.getCurrent()[0].height).toBe(before.height)
    clock.time = 170
    clock.tick()
    expect(motion.getCurrent()[0].width).toBe(83.5)
    clock.time = 200
    clock.tick()
    expect(motion.getCurrent()).toEqual([final])
  })
  it('hands motion to synchronous setup only, then forgets it on removal', async () => {
    const bind = barTransitionForLayer<typeof rect>()
    const element = {} as Element
    const first = bind(element, () => {})
    first.update([rect], { ...options, duration: 0 })
    first.stop()
    const second = bind(element, () => {})
    second.update([{ ...rect, width: 100 }], options)
    expect(second.getCurrent()[0]).toMatchObject({ width: 20, height: 50 })
    second.stop()
    await Promise.resolve()
    const fresh = bind(element, () => {})
    fresh.update([rect], options)
    expect(fresh.getCurrent()[0].height).toBe(1)
    fresh.stop()
  })
  it('grows a new negative-direction rectangle from its baseline and clears removed items', () => {
    const motion = createBarTransition<typeof rect>(() => {})
    motion.update([rect], options)
    expect(motion.getCurrent()[0]).toMatchObject({ height: 1, y: 49 })
    motion.update([], options)
    expect(motion.getCurrent()).toEqual([])
    motion.update([{ ...rect, height: 0, y: 50 }], { ...options, duration: 0 })
    expect(motion.getCurrent()[0]).toMatchObject({ height: 0, y: 50 })
  })
})
