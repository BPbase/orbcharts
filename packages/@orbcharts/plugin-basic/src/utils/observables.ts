import { nextHighlightHover, plotHighlightStyles, sameHighlightHover, selectHighlight } from '../../../../shared/highlight'
import * as d3 from 'd3'
// import { Observable, merge, distinctUntilChanged, fromEvent } from 'rxjs'
import {
  combineLatest,
  distinctUntilChanged,
  fromEvent,
  map,
  merge,
  scan,
  startWith,
  of,
  shareReplay,
  Observable,
  debounceTime
} from 'rxjs'
import type {
  Theme
} from '@orbcharts/core'
import type {
  ComputedDatum
} from '../types/ComputedData'
import type {
  EventData, PluginInfo
} from '@orbcharts/core'
import type {
  Layout,
  Padding,
  PaddingParam,
  GraphicStyles,
  HighlightSelection,
  ContainerPositionScaled,
  Container
} from '../types/PluginParams'
import { panelTrack } from './orbchartsUtils'
import { resolvePadding } from './requiredPadding'

// interface DatumUnknown {
//   value: number | null
//   id: string
//   // label: string
//   seriesLabel?: string // 要符合每一種computedData所以不一定會有seriesLabel
//   groupLabel?: string // 要符合每一種computedData所以不一定會有groupLabel
// }

export function d3EventObservable(selection: d3.Selection<any, any, any, any>, event: any) {
  // Start with an observable that will never emit
  let obs: Observable<MouseEvent> = new Observable(() => {});
  selection.each(function () {
      // Create observables from each of the elements
      const events: Observable<MouseEvent> = fromEvent(this, event);
      // Merge the observables into one
      obs = merge(obs, events);
  });
  return obs;
}

export function resizeObservable(elem: HTMLElement | Element): Observable<DOMRectReadOnly> {
  return new Observable(subscriber => {
    const ro = new ResizeObserver(entries => {
      const entry = entries[0]
      if (entry && entry.contentRect) {
        subscriber.next(entry.contentRect)
      }
    })

    ro.observe(elem)
    return function unsubscribe() {
      ro.unobserve(elem)
    }
  })
}

/** 版面：padding 可為像素或百分比（百分比依圖表尺寸換算） */
export function layoutObservable({size$, padding$}: {size$: Observable<{ width: number, height: number }>, padding$: Observable<Padding | PaddingParam>}): Observable<Layout> {
  return combineLatest({
    size: size$,
    padding: padding$
  }).pipe(
    debounceTime(0),
    map(data => {
      const padding = resolvePadding(data.padding, data.size)
      const width = data.size.width - padding.left - padding.right
      const height = data.size.height - padding.top - padding.bottom
      const layout: Layout = {
        rootWidth: data.size.width,
        rootHeight: data.size.height,
        width: width > 0 ? width : 0,
        height: height > 0 ? height : 0,
        left: padding.left,
        right: padding.right,
        top: padding.top,
        bottom: padding.bottom
      }
      return layout
    }),
    distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
    shareReplay(1)
  )
}

type HighlightDatum = Pick<ComputedDatum<'grid'>, 'id' | 'name' | 'series' | 'category'>

interface HighlightSources<D> {
  datumList$: Observable<D[]>
  styles$: Observable<GraphicStyles>
  event$: Observable<EventData>
  datasetIndex$?: Observable<number | undefined>
}

export function highlightHoverObservable(
  event$: Observable<EventData>,
  kind?: (target: EventData['target']) => unknown
) {
  return event$.pipe(
    scan(nextHighlightHover<EventData>, null),
    startWith(null),
    distinctUntilChanged((a, b) => sameHighlightHover(a, b) &&
      kind?.(a?.target ?? null) === kind?.(b?.target ?? null))
  )
}

export function highlightStateObservable<D extends HighlightDatum>({
  datumList$, styles$, event$, datasetIndex$ = of(undefined)
}: HighlightSources<D>): Observable<HighlightSelection & { rows: D[] }> {
  const hover$ = highlightHoverObservable(event$)
  return combineLatest({ rows: datumList$, styles: styles$, hover: hover$, dataset: datasetIndex$ }).pipe(
    debounceTime(0),
    map(({ rows, styles, hover, dataset }) => {
      const local = dataset == null || hover?.datasetIndex == null || dataset === hover.datasetIndex
      const target = local || styles.highlightTarget !== 'datum' ? hover?.target : null
      // An aggregate can identify multiple rows without directly hitting a point.
      const members: readonly { id: string }[] | undefined = hover?.data?.highlightMembers
      if (local && target && styles.highlightTarget === 'datum' && Array.isArray(members)) {
        const keys = new Set(members.map(d => d.id))
        const selected = rows.filter(d => keys.has(d.id))
        return { rows: selected, ids: new Set(selected.map(d => d.id)), directId: null }
      }
      return selectHighlight(rows, styles.highlightTarget, target ?? null, styles.highlightDefault,
        local && hover?.pluginName !== 'Legend' && !Array.isArray(members))
    })
  )
}

export function plotHighlightState<D extends HighlightDatum>(
  props: {
    context: { plugins$: Observable<readonly PluginInfo[]>, event$: Observable<EventData> }
    pluginParams$: Observable<{ styles: GraphicStyles, datasetIndex: number }>
    highlightMatches$?: Observable<boolean>
  },
  datumList$: Observable<D[]>
) {
  const { context, pluginParams$ } = props
  const state$ = highlightStateObservable({
    datumList$,
    styles$: combineLatest([pluginParams$, context.plugins$]).pipe(
      map(pair => plotHighlightStyles(pair)),
      distinctUntilChanged()
    ),
    datasetIndex$: pluginParams$.pipe(map(params => params.datasetIndex), distinctUntilChanged()),
    event$: context.event$
  }).pipe(shareReplay({ bufferSize: 1, refCount: true }))
  props.highlightMatches$ = state$.pipe(map(state => state.ids.size > 0))
  return state$
}

// Existing layers and custom plugins consume the selected rows.
export function highlightObservable<D extends HighlightDatum>(sources: HighlightSources<D>): Observable<D[]> {
  return highlightStateObservable(sources).pipe(map(selection => selection.rows))
}

export const seriesDataMapObservable = <DatumType extends ComputedDatum<'series' | 'grid'>>({ datumList$ }: { datumList$: Observable<DatumType[]> }) => {
  return datumList$.pipe(
    map(data => {
      const SeriesDataMap: Map<string, DatumType[]> = new Map()
      data.forEach(d => {
        const seriesData = SeriesDataMap.get(d.series) ?? []
        seriesData.push(d)
        SeriesDataMap.set(d.series, seriesData)
      })
      return SeriesDataMap
    })
  )
}

// export const groupDataMapObservable = <DatumType extends ComputedDatum<'grid'>> ({ datumList$ }: { datumList$: Observable<DatumType[]> }) => {
//   return datumList$.pipe(
//     map(data => {
//       const GroupDataMap: Map<string, DatumType[]> = new Map()
//       data.forEach(d => {
//         const groupData = GroupDataMap.get(d.category) ?? []
//         groupData.push(d)
//         GroupDataMap.set(d.category, groupData)
//       })
//       return GroupDataMap
//     })
//   )
// }

export const categoryDataMapObservable = <DatumType extends ComputedDatum<'series' | 'multivariate' | 'graph' | 'tree'>> ({ datumList$ }: { datumList$: Observable<DatumType[]> }) => {
  return datumList$.pipe(
    map(data => {
      const GroupDataMap: Map<string, DatumType[]> = new Map()
      data
        .filter(d => d.category != null)
        .forEach(d => {
          const groupData = GroupDataMap.get(d.category) ?? []
          groupData.push(d)
          GroupDataMap.set(d.category, groupData)
        })
      return GroupDataMap
    })
  )
}

export const fontSizePxObservable = (chartParams$: Observable<Theme>) => {
  return chartParams$.pipe(
    map(d => d.fontSize),
    distinctUntilChanged(),
    map(data => {
      let value = NaN
      if (typeof data === 'string') {
        if (data.includes('rem')) {
          const rootFontSizePx = parseFloat(getComputedStyle(document.documentElement).fontSize)
          const num = parseFloat(data)
          value = num * rootFontSizePx
        } else if (data.includes('px')) {
          value = parseFloat(data)
        }
      } else if (typeof data === 'number') {
        return data
      }
      return value ? value : 14 // default
    })
  )
}

export const containerSizeObservable = ({ layout$, containerPosition$, container$ }: {
  layout$: Observable<Layout>
  containerPosition$: Observable<ContainerPositionScaled[]>
  container$: Observable<Container>
}) => {
  const rows$ = containerPosition$.pipe(
    map(containerPosition => {
      const maxRowIndex = containerPosition.reduce((acc, current) => {
        return current.rowIndex > acc ? current.rowIndex : acc
      }, 0)
      return maxRowIndex + 1
    }),
    distinctUntilChanged(),
  )

  const columns$ = containerPosition$.pipe(
    map(containerPosition => {
      const maxColumnIndex = containerPosition.reduce((acc, current) => {
        return current.columnIndex > acc ? current.columnIndex : acc
      }, 0)
      return maxColumnIndex + 1
    }),
    distinctUntilChanged()
  )

  return combineLatest({
    layout: layout$,
    rows: rows$,
    columns: columns$,
    container: container$
  }).pipe(
    debounceTime(0),
    map(data => {
      // const width = (data.layout.rootWidth / data.columns) - (data.layout.left + data.layout.right)
      // const height = (data.layout.rootHeight / data.rows) - (data.layout.top + data.layout.bottom)
      const columnGap = data.container.columnGap === 'auto'
        ? data.layout.left + data.layout.right
        : data.container.columnGap
      const rowGap = data.container.rowGap === 'auto'
        ? data.layout.top + data.layout.bottom
        : data.container.rowGap
      return {
        width: panelTrack(data.layout.width, data.columns, columnGap).size,
        height: panelTrack(data.layout.height, data.rows, rowGap).size
      }
    }),
    distinctUntilChanged((a, b) => a.width === b.width && a.height === b.height),
    // shareReplay(1)
  )
}