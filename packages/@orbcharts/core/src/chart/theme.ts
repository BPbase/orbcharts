import type { Colors, Theme, ThemePreset } from '../types'

function invalid(field: string): never {
  throw new TypeError(`OrbCharts requires a complete theme. Invalid or missing ${field}.`)
}

function colorList(value: readonly string[], field: string, minimum = 1): string[] {
  if (!Array.isArray(value) || value.length < minimum || !Array.from(value).every(c => typeof c === 'string' && c.length > 0)) {
    invalid(field)
  }
  return [...value]
}

function copyColors(colors: ThemePreset['colors']['light'], field: string): Colors {
  if (!colors) invalid(field)
  for (const key of ['primary', 'secondary', 'background'] as const) {
    if (typeof colors[key] !== 'string' || !colors[key]) invalid(field + '.' + key)
  }
  for (const key of ['positive', 'negative'] as const) {
    if (colors[key] !== undefined && typeof colors[key] !== 'string') invalid(field + '.' + key)
  }
  if (!colors.trendColors || typeof colors.trendColors.red !== 'string' || typeof colors.trendColors.green !== 'string') {
    invalid(field + '.trendColors')
  }
  return {
    ...colors,
    data: colorList(colors.data, field + '.data'),
    dataContrast: colorList(colors.dataContrast, field + '.dataContrast'),
    sequential: colorList(colors.sequential, field + '.sequential', 2),
    diverging: colorList(colors.diverging, field + '.diverging', 2),
    trendColors: { ...colors.trendColors },
    // Keep optional keys addressable by deepOverwrite when the first patch supplies them.
    positive: colors.positive,
    negative: colors.negative
  }
}

/** Materialize chart-owned color tables, even when multiple charts use the same preset. */
export function copyTheme(theme: ThemePreset | undefined): Theme {
  if (!theme) invalid('options.theme')
  if (!['auto', 'light', 'dark'].includes(theme.colorScheme)) invalid('theme.colorScheme')
  if (typeof theme.fontSize !== 'string' && typeof theme.fontSize !== 'number') invalid('theme.fontSize')
  if (theme.trendColor !== undefined && !['auto', 'redUp', 'greenUp'].includes(theme.trendColor)) invalid('theme.trendColor')
  return {
    colorScheme: theme.colorScheme,
    fontSize: theme.fontSize,
    trendColor: theme.trendColor,
    colors: {
      light: copyColors(theme.colors?.light, 'theme.colors.light'),
      dark: copyColors(theme.colors?.dark, 'theme.colors.dark')
    }
  }
}
