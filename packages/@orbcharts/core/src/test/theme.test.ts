import { describe, expect, it } from 'vitest'
import { OrbCharts } from '../OrbCharts'
import { copyTheme } from '../chart/theme'
import { testTheme } from './fixtures'

describe('explicit themes', () => {
  it('rejects missing options and incomplete themes before using the container', () => {
    const element = {} as HTMLElement
    // @ts-expect-error v4 callers may omit options in JavaScript
    expect(() => new OrbCharts(element)).toThrow('options.theme')
    // @ts-expect-error theme is mandatory
    expect(() => new OrbCharts(element, {})).toThrow('options.theme')
    // @ts-expect-error a patch is not a complete initial theme
    expect(() => new OrbCharts(element, { theme: { colorScheme: 'dark' } })).toThrow('theme.fontSize')
    const light = { ...testTheme.colors.light, sequential: ['blue'] }
    expect(() => copyTheme({ ...testTheme, colors: { ...testTheme.colors, light } })).toThrow('light.sequential')
  })
})
