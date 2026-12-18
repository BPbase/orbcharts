export const DEFAULT_VISIBLE_SERIES = 'all' as const

export const VISIBLE_SERIES_RULE = {
  toBe: '"all" | string[]',
  test: (value: unknown) => value === DEFAULT_VISIBLE_SERIES ||
    (Array.isArray(value) && value.every(name => typeof name === 'string'))
}

interface Visibility {
  visibleSeries: 'all' | string[]
  visibleFilter: unknown
}

// Rebuilding a filter for style-only changes can restart simulations or playback.
export function sameVisibility(a: Visibility, b: Visibility) {
  const names = b.visibleSeries
  return a.visibleFilter === b.visibleFilter && (a.visibleSeries === names ||
    (Array.isArray(a.visibleSeries) && Array.isArray(names) &&
      a.visibleSeries.length === names.length && a.visibleSeries.every((name, i) => name === names[i])))
}

/** Match final model series names without reordering or renumbering rows. */
export function seriesFilter<D extends { series: string }, R extends boolean | null>(
  { visibleSeries, visibleFilter }: { visibleSeries: Visibility['visibleSeries'], visibleFilter: (row: D) => R }
) {
  if (!Array.isArray(visibleSeries)) return visibleFilter
  const names = new Set(visibleSeries)
  return (row: D) => names.has(row.series) && (visibleFilter ? visibleFilter(row) : true)
}
