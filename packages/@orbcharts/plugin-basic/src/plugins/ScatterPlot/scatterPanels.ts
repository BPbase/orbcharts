import { group } from 'd3'
import type { ModelDatumMultivariate } from '@orbcharts/core'
import { groupPanels, type PanelGroup, type ScatterPanelMode } from '../../utils/panel/grouping'

type Observation = Pick<ModelDatumMultivariate, 'categoryIndex' | 'category' | 'series'>

// The first series can be missing categories. Use the dataset's encoded
// category order, keeping series and observation order within each slot.
export function scatterGroups<T extends Observation>(series: T[][], mode: ScatterPanelMode): PanelGroup<T[]>[] {
  if (mode !== 'category') return groupPanels(series, mode, rows => rows[0]?.series ?? '')
  return [...group(series.flat(), d => d.categoryIndex, d => d.series)]
    .sort(([a], [b]) => a - b)
    .map(([, bySeries]) => {
      const items = [...bySeries.values()]
      const title = items[0][0].category
      return { key: 'category:' + title, title, items }
    })
}

// Projection, visibility and frame selection preserve the original series
// order. Match the remaining observations to the complete list of slots.
export function scatterRows<T extends Observation>(rows: T[][], panels: PanelGroup<Observation[]>[], mode: ScatterPanelMode): T[][] {
  if (mode !== 'category') return rows
  const visible = group(rows.flat(), d => d.categoryIndex)
  return panels.map(panel => visible.get(panel.items[0][0].categoryIndex) ?? [])
}
