import {
  combineLatest,
  distinctUntilChanged,
  debounceTime,
  filter,
  map,
  merge,
  takeUntil,
  shareReplay,
  switchMap,
  Subject,
  Observable
} from 'rxjs'
import type {
  ModelDatumSeries,
  ModelDataSeries,
  // DataFormatterTypeMap,
  // ContainerPosition,
  // Layout
} from '@orbcharts/core'
import type { PartitionPlotPluginParams } from './types'
import type { Layout, ContainerPosition } from '../../types/PluginParams'
import type { ComputedDatumSeries } from '../../types/ComputedData'
import { calcContainerPosition } from '../../utils/orbchartsUtils'

export const seriesComputedDataObservable = ({ selectedSeriesData$, pluginParams$ }: {
  selectedSeriesData$: Observable<ModelDataSeries>
  pluginParams$: Observable<PartitionPlotPluginParams>
}): Observable<ComputedDatumSeries[][]> => {
  // 只依賴會影響資料計算的欄位（sort、visibleFilter），避免 styles 之類的樣式更新
  // 也觸發整份資料重新計算，造成不必要的重繪與動畫（例如force simulation重新啟動）
  const sortAndVisibleFilter$ = pluginParams$.pipe(
    map(pluginParams => ({ sort: pluginParams.sort, visibleFilter: pluginParams.visibleFilter })),
    distinctUntilChanged((a, b) => a.sort === b.sort && a.visibleFilter === b.visibleFilter)
  )
  return combineLatest({
    selectedSeriesData: selectedSeriesData$,
    sortAndVisibleFilter: sortAndVisibleFilter$
  }).pipe(
    debounceTime(0),
    map(({ selectedSeriesData, sortAndVisibleFilter }) => {
      return selectedSeriesData
          // 攤為一維陣列
          .flat()
          // 排序後給 seq
          .sort(sortAndVisibleFilter.sort ?? undefined)
          .map((datum, index) => {
            const visibleFilter = sortAndVisibleFilter.visibleFilter
            return {
              ...datum,
              visible: visibleFilter ? Boolean(visibleFilter(datum)) : true,
              seq: index
            }
          })
          // 恢復原排序
          .sort((a, b) => a.index - b.index)
          // 依seriesIndex分組（二維陣列）
          .reduce<ComputedDatumSeries[][]>((acc, datum) => {
            if (!acc[datum.seriesIndex]) {
              acc[datum.seriesIndex] = []
            }
            acc[datum.seriesIndex].push(datum)
            return acc
          }, [])
      })
  )
}

export const datumLabelsObservable = ({ selectedSeriesData$ }: { selectedSeriesData$: Observable<ModelDataSeries> }) => {
  const DatumLabels = new Set<string>()
  return selectedSeriesData$.pipe(
    map(selectedSeriesData => {
      selectedSeriesData.forEach(series => {
        series.forEach(datum => {
          DatumLabels.add(datum.name)
        })
      })
      return Array.from(DatumLabels)
    }),
  )
}

export function panelMode(params: PartitionPlotPluginParams): PartitionPlotPluginParams['separateBy'] | 'series-name' {
  if (params.separateBy && params.separateBy !== 'none') return params.separateBy
  if (params.separateSeries && params.separateName) return 'series-name'
  if (params.separateSeries) return 'series'
  return params.separateName ? 'name' : 'none'
}

export function panelTitle(d: ComputedDatumSeries, mode: ReturnType<typeof panelMode>) {
  if (mode === 'none') return ''
  if (mode === 'series-name') return d.series + ' / ' + d.name
  return d[mode]
}

export const seriesLabelsObservable = ({ selectedSeriesData$ }: { selectedSeriesData$: Observable<ModelDataSeries> }) => {
  return selectedSeriesData$.pipe(
    map(data => {
      const seriesLabels = data
        .filter(series => series.length)
        .map(series => {
          return series[0].series
        })
      return Array.from(new Set(seriesLabels))
    }),
    distinctUntilChanged((a, b) => {
      return JSON.stringify(a) === JSON.stringify(b)
    }),
  )
}

export const seriesVisibleComputedDataObservable = ({ seriesComputedData$ }: { seriesComputedData$: Observable<ComputedDatumSeries[][]> }) => {
  return seriesComputedData$.pipe(
    map(data => {
      return data.map(series => {
        return series.filter(datum => datum.visible != false)
      })
    })
  )
}

export function partitionPanels(series: ComputedDatumSeries[][], mode: ReturnType<typeof panelMode>) {
  if (mode === 'none') return [series.flat().sort((a, b) => a.seq - b.seq)]
  const groups = new Map<string, ComputedDatumSeries[]>()
  for (const d of series.flat()) {
    const key = mode === 'series-name' ? JSON.stringify([d.series, d.name]) : panelTitle(d, mode)
    const group = groups.get(key)
    if (group) group.push(d)
    else groups.set(key, [d])
  }
  const panels = Array.from(groups.values())
  if (mode === 'series-name') return panels.sort((a, b) => a[0].seq - b[0].seq)
  return panels.map(rows => rows.sort((a, b) => a.seq - b.seq))
}

// 所有container位置（對應series）
export const seriesContainerPositionObservable = ({ computedSortedData$, pluginParams$, layout$ }: {
  computedSortedData$: Observable<ComputedDatumSeries[][]>
  pluginParams$: Observable<PartitionPlotPluginParams>
  layout$: Observable<Layout>
}): Observable<ContainerPosition[]> => {

  const gridContainerPosition$ = combineLatest({
    computedSortedData: computedSortedData$,
    pluginParams: pluginParams$,
    layout: layout$,
  }).pipe(
    switchMap(async (d) => d),
    map(data => {
      // 已分類資料的分類數量
      const amount = data.computedSortedData.length

      return calcContainerPosition(data.layout, data.pluginParams.container, amount)
    })
  )

  return gridContainerPosition$
}

export const datumContainerPositionMapObservable = ({ seriesContainerPosition$, computedSortedData$ }: {
  seriesContainerPosition$: Observable<ContainerPosition[]>
  computedSortedData$: Observable<ComputedDatumSeries[][]>
}) => {
  return combineLatest({
    seriesContainerPosition: seriesContainerPosition$,
    computedSortedData: computedSortedData$,
  }).pipe(
    switchMap(async (d) => d),
    map(data => {
      return new Map<string, ContainerPosition>(
        data.computedSortedData
          .map((series, seriesIndex) => {
            return series.map(datum => {
              const m: [string, ContainerPosition] = [datum.id, data.seriesContainerPosition[seriesIndex]]
              return m
            })
          })
          .flat()
      )
    })
  )
}