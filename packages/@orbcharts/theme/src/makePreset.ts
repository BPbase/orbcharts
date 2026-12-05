import type { ThemePreset } from '@orbcharts/core'

interface Palette {
  data: string[]
  sequential?: string[]
  diverging?: string[]
  background?: string
  secondary?: string
}

function colors(palette: Palette, dark: boolean) {
  const background = palette.background ?? '#FFFFFF'
  return Object.freeze({
    data: Object.freeze(palette.data),
    background,
    primary: dark ? '#FFFFFF' : '#000000',
    secondary: palette.secondary ?? (dark ? '#4C535C' : '#e0e0e0'),
    dataContrast: Object.freeze(['#ffffff', '#000000']),
    sequential: Object.freeze(palette.sequential ?? [background, palette.data[0]]),
    diverging: Object.freeze(palette.diverging ?? [palette.data[1], background, palette.data[0]]),
    trendColors: Object.freeze(dark
      ? { red: '#FF7A7A', green: '#7ED97A' }
      : { red: '#E15759', green: '#59A14F' })
  })
}

export function makePreset(palette: { light: Palette; dark: Palette }): ThemePreset {
  return Object.freeze({
    colorScheme: 'light',
    fontSize: '0.875rem',
    trendColor: 'auto',
    colors: Object.freeze({ light: colors(palette.light, false), dark: colors(palette.dark, true) })
  })
}
