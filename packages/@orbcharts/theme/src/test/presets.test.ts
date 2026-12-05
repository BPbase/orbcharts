import { describe, expect, it } from 'vitest'
import * as presets from '../index.js'

function expectFrozen(value: unknown) {
  if (value && typeof value === 'object') {
    expect(Object.isFrozen(value)).toBe(true)
    for (const child of Object.values(value)) expectFrozen(child)
  }
}

describe('public theme presets', () => {
  it('exports all seventeen camelCase objects', () => {
    expect(Object.keys(presets).sort()).toEqual([
      'afterimage', 'ambassador', 'apogee', 'chromatophore', 'classic', 'dustLane',
      'fieldNotes', 'foxfire', 'furrow', 'harbor', 'iris', 'landingTrace', 'moonveil',
      'orionSpur', 'pulsar', 'signal', 'wheatprint'
    ])
  })

  for (const [name, preset] of Object.entries(presets)) {
    it(name + ' has two complete palettes and is deeply frozen', () => {
      expect(Object.getPrototypeOf(preset)).toBe(Object.prototype)
      expectFrozen(preset)
      for (const colors of Object.values(preset.colors)) {
        expect(colors.data).toHaveLength(20)
        expect(new Set(colors.data).size).toBe(20)
        expect(colors.sequential.length).toBeGreaterThanOrEqual(2)
        expect(colors.diverging.length).toBeGreaterThanOrEqual(3)
        for (const color of [
          ...colors.data, ...colors.dataContrast, ...colors.sequential, ...colors.diverging,
          colors.background, colors.primary, colors.secondary, ...Object.values(colors.trendColors)
        ]) expect(color).toMatch(/^#[0-9a-f]{6}$/i)
      }
    })
  }
})
