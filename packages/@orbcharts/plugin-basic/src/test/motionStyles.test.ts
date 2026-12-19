import { afterEach, describe, expect, it, vi } from 'vitest'
import * as plugins from '../plugins'
import { DEFAULT_MOTION_DURATIONS, MOTION_VALIDATOR_RULES } from '../../../../shared/motion'
import { createHighlightMotion } from '../../../../shared/highlightMotion'

describe('shared chart motion', () => {
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

  it('supplies consistent defaults and permits independent overrides', () => {
    const expected = { transitionDuration: 500, viewportTransitionDuration: 100, highlightEnterDuration: 0, highlightLeaveDuration: 200 }
    expect(DEFAULT_MOTION_DURATIONS).toEqual(expected)
    for (const [name, Plot] of Object.entries(plugins)) {
      if (!name.endsWith('Plot') || typeof Plot !== 'function') continue
      const chart = new (Plot as typeof plugins.GridPlot)({})
      try {
        expect(chart.getParams(), name).toMatchObject({ styles: {
          ...expected, unhighlightedOpacity: 0.3, highlightDefault: null,
          highlightTarget: name === 'NetworkPlot' ? 'adjacent' : 'datum'
        } })
        chart.updateParams({ styles: { viewportTransitionDuration: 0, highlightEnterDuration: 80 } })
        expect(chart.getParams(), name).toMatchObject({ styles: { ...expected, viewportTransitionDuration: 0, highlightEnterDuration: 80 } })
      } finally {
        chart.destroy()
      }
    }
  })

  it('validates milliseconds including zero', () => {
    for (const rule of Object.values(MOTION_VALIDATOR_RULES)) {
      for (const value of [NaN, Infinity, -1, '100', null]) expect(rule.test(value)).toBe(false)
      for (const value of [0, 0.5, 500]) expect(rule.test(value)).toBe(true)
    }
  })

  it('retargets from the displayed opacity and honors each duration', () => {
    let tick: FrameRequestCallback = () => {}
    let now = 0
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => { tick = fn; return 1 })
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
    const motion = createHighlightMotion(() => {})
    const styles = { ...DEFAULT_MOTION_DURATIONS, unhighlightedOpacity: 0.2, highlightEnterDuration: 100 }
    motion.update(['A'], styles)
    tick(now = 50)
    expect(motion.getOpacity('B', 0.1)).toBe(0.1)
    expect(motion.getOpacity('B', 0.5)).toBeCloseTo(0.35)
    expect(motion.getOpacity('B')).toBeCloseTo(0.6)
    motion.update(['B'], styles)
    expect(motion.getOpacity('B')).toBeCloseTo(0.6)
    tick(now = 150)
    expect(motion.getOpacity('B')).toBe(1)
    expect(motion.getOpacity('A')).toBeCloseTo(0.2)
    motion.update([], styles)
    tick(now = 250)
    expect(motion.getOpacity('A')).toBeCloseTo(0.6)
    tick(now = 350)
    expect(motion.getOpacity('A')).toBe(1)
    motion.update(['A'], { ...styles, highlightEnterDuration: 0 })
    expect(motion.getOpacity('B')).toBeCloseTo(0.2)
    motion.stop()
  })
})
