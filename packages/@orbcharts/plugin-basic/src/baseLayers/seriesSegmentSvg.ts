import type { HighlightSelection } from '../types/PluginParams'
import type { Selection } from 'd3'
import { combineLatest, debounceTime, map, takeUntil, type Observable, type Subject } from 'rxjs'
import type { EventData } from '@orbcharts/core'
import type { ComputedDatumGrid, GraphicStyles } from '../types'
import type { ComputedLayoutDatumGrid } from '../plugins/GridPlot/types'
import { createSegmentHighlight } from './segmentHighlight'

type Segment = ComputedLayoutDatumGrid[]
export interface SegmentGroup {
  hits: Selection<SVGPathElement, Segment, any, any>
  paint: (highlight: ReturnType<typeof createSegmentHighlight>) => void
}

export function bindSegmentSvg(options: {
  pluginName: string
  layerName: string
  groups$: Observable<SegmentGroup[]>
  pointerEnabled$: Observable<boolean>
  position$: Observable<(event: MouseEvent) => { categoryLabel: string }>
  CategoryDataMap$: Observable<Map<string, ComputedDatumGrid[]>>
  gridHighlightState$: Observable<HighlightSelection>
  styles$: Observable<GraphicStyles>
  eventTrigger$: Subject<EventData<'grid'>>
  destroy$: Observable<unknown>
}) {
  const { pluginName, layerName, groups$, pointerEnabled$, position$, CategoryDataMap$,
    gridHighlightState$, styles$, eventTrigger$, destroy$ } = options
  let groups: SegmentGroup[] = []
  const highlight = createSegmentHighlight(() => groups.forEach(g => g.paint(highlight)))
  const segments$ = combineLatest([groups$, pointerEnabled$, position$, CategoryDataMap$]).pipe(
    map(([next, enabled, position, categories]) => {
      groups = next
      for (const { hits } of groups) {
        hits.style('pointer-events', () => enabled ? null : 'none')
          .on('mouseover mousemove mouseout click', (event: MouseEvent, segment) => {
            if (!segment.length) return
            const rows = categories.get(position(event).categoryLabel)
            const target = rows?.find(d => d.series === segment[0].series) ?? segment[0]
            eventTrigger$.next({ pluginName, layerName, target, event,
              eventName: event.type as 'mouseover' | 'mousemove' | 'mouseout' | 'click' })
          })
      }
      return groups.flatMap(g => g.hits.data())
    })
  )
  combineLatest([segments$, gridHighlightState$, styles$]).pipe(
    debounceTime(0), takeUntil(destroy$)
  ).subscribe(([segments, state, styles]) => highlight.update(segments, state, styles))
  return highlight.stop
}
