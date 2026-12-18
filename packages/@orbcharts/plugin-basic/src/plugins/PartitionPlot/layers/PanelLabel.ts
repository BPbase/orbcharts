import { combineLatest, debounceTime, map } from 'rxjs'
import { createPanelLabel } from '../../../baseLayers/BasePanelLabel'
import { panelHeaderHeight } from '../../../utils/panel/layout'
import { panelTitle } from '../contextObservables'
import type { PartitionPlotExtendContext, PartitionPlotPluginParams } from '../types'

export const PanelLabel = createPanelLabel<PartitionPlotExtendContext, PartitionPlotPluginParams>(
  (context, pluginParams$) => combineLatest({
    boxes: context.panelBoxes$, panels: context.computedSortedData$, layout: context.layout$,
    font: context.fontSizePx$, plugin: pluginParams$
  }).pipe(debounceTime(0), map(({ boxes, panels, layout, font, plugin }) => {
    const mode = plugin.separateBy
    if (mode === 'none') return []
    return panels.flatMap(([datum], i) => {
      const box = boxes[i]
      if (!datum || !box) return []
      const title = panelTitle(datum, mode)
      return [{
        key: mode + ':' + title,
        title, datum, maxWidth: box.width, x: layout.left + box.centerX,
        y: layout.top + box.startY + panelHeaderHeight(font, box.height) / 2
      }]
    })
  }))
)
