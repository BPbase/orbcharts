import type { ColorType, ModelDatumBase } from '@orbcharts/core'

export const SERIES_MODES = ['none', 'series'] as const
export const SCATTER_MODES = [...SERIES_MODES, 'category'] as const
export const PARTITION_MODES = [...SCATTER_MODES, 'name'] as const
export type ScatterPanelMode = typeof SCATTER_MODES[number]
export type SeriesPanelMode = typeof SERIES_MODES[number]
export type SeparateBy = typeof PARTITION_MODES[number]
export const DEFAULT_SEPARATE_BY = 'none'

export function separateByRule(modes: readonly SeparateBy[]) {
  return { toBe: modes.join(' | '), test: (value: unknown) => modes.some(mode => value === mode) }
}

export interface PanelLabelParams {
  /** 面板標題文字顏色。 */
  labelColorType: ColorType
}

export interface PanelHeading {
  key: string
  title: string
  datum: ModelDatumBase
  x: number
  y: number
  maxWidth?: number
}

export interface PanelGroup<T> {
  key: string
  title: string
  items: T[]
}

// The caller selects the grouping field. An item may be an entire series
// (GridPlot or ScatterPlot) or a single observation (PartitionPlot).
export function groupPanels<T>(items: readonly T[], mode: SeparateBy, field: (item: T) => string): PanelGroup<T>[] {
  if (mode === 'none') return [{ key: 'none', title: '', items: [...items] }]
  const groups = new Map<string, PanelGroup<T>>()
  for (const item of items) {
    const title = field(item)
    let group = groups.get(title)
    if (!group) {
      group = { key: mode + ':' + title, title, items: [] }
      groups.set(title, group)
    }
    group.items.push(item)
  }
  return [...groups.values()]
}
