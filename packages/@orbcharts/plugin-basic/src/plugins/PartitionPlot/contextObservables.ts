import { sameVisibility, seriesFilter } from '../../../../../shared/visibleSeries'
import { DEFAULT_CONTAINER } from '../../const/sharedPluginParams'
import { groupPanels } from '../../utils/panel/grouping'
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
    distinctUntilChanged((a, b) => a.sort === b.sort && sameVisibility(a, b)),
    map(p => ({ sort: p.sort, visibleFilter: seriesFilter(p) }))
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

export function panelTitle(d: ComputedDatumSeries, mode: PartitionPlotPluginParams['separateBy']) {
  if (mode === 'none') return ''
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

export function partitionPanels(series: ComputedDatumSeries[][], mode: PartitionPlotPluginParams['separateBy']) {
  return groupPanels(series.flat(), mode, d => panelTitle(d, mode))
    .map(({ items }) => items.sort((a, b) => a.seq - b.seq))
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

      const container = data.pluginParams.separateBy === 'none' ? DEFAULT_CONTAINER : data.pluginParams.container
      return calcContainerPosition(data.layout, container, amount)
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