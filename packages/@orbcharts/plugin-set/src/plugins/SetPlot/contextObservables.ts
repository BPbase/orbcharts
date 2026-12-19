import { sameVisibility, seriesFilter } from '../../../../../shared/visibleSeries'
import {
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  map
} from 'rxjs'
import type { Observable } from 'rxjs'
import type { ModelDataSeries } from '@orbcharts/core'
import type { ComputedDatumSeries, SetPlotPluginParams } from './types'

export const setComputedDataObservable = ({
  selectedSeriesData$,
  pluginParams$
}: {
  selectedSeriesData$: Observable<ModelDataSeries>
  pluginParams$: Observable<SetPlotPluginParams>
}): Observable<ComputedDatumSeries[][]> => {
  const visibleFilter$ = pluginParams$.pipe(
    distinctUntilChanged((a, b) => sameVisibility(a, b)),
    map(p => seriesFilter(p))
  )
  return combineLatest({
    selectedSeriesData: selectedSeriesData$,
    visibleFilter: visibleFilter$
  }).pipe(
    debounceTime(0),
    map(({ selectedSeriesData, visibleFilter }) => {
      return (selectedSeriesData ?? []).map(seriesArr =>
        seriesArr.map(datum => ({
          ...datum,
          visible: visibleFilter ? Boolean(visibleFilter(datum)) : true
        }))
      )
    })
  )
}

export const setVisibleComputedDataObservable = (
  computedData$: Observable<ComputedDatumSeries[][]>
): Observable<ComputedDatumSeries[]> => {
  return computedData$.pipe(
    map(data => data.flat().filter(d => d.visible))
  )
}
