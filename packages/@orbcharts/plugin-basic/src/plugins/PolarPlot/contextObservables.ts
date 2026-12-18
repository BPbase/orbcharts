import { sameVisibility, seriesFilter } from '../../../../../shared/visibleSeries'
import {
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  map,
  shareReplay,
  type Observable
} from 'rxjs'
import type { ModelDataGrid, PluginInfo } from '@orbcharts/core'
import type { ComputedDatumGrid } from '../../types/ComputedData'
import type { Layout } from '../../types/PluginParams'
import { getMinMaxValue } from '../../utils/orbchartsUtils'
import { calcStackLayout, getStackExtent, type StackLayout } from '../../utils/stackLayout'
import { computePolarGeometry, computePolarValueDomain } from './polarLayout'
import type { PolarGeometry, PolarPlotPluginParams } from './types'

export const polarComputedDataObservable = ({
  selectedGridData$,
  pluginParams$
}: {
  selectedGridData$: Observable<ModelDataGrid>
  pluginParams$: Observable<PolarPlotPluginParams>
}): Observable<ComputedDatumGrid[][]> => {
  const visibleFilter$ = pluginParams$.pipe(
    distinctUntilChanged((a, b) => sameVisibility(a, b)),
    map(p => seriesFilter(p))
  )
  return combineLatest({
    selectedGridData: selectedGridData$,
    visibleFilter: visibleFilter$
  }).pipe(
    debounceTime(0),
    map(({ selectedGridData, visibleFilter }) => {
      if (!Array.isArray(selectedGridData)) return []
      return selectedGridData.map(seriesRow =>
        seriesRow.map(datum => ({
          ...datum,
          visible: visibleFilter ? Boolean(visibleFilter(datum)) : true
        }))
      )
    }),
    shareReplay(1)
  )
}

export const polarVisibleComputedDataObservable = (
  computedData$: Observable<ComputedDatumGrid[][]>
): Observable<ComputedDatumGrid[][]> => {
  return computedData$.pipe(
    map(data =>
      data
        .map(row => row.filter(d => d.visible !== false))
        .filter(row => row.length > 0)
    ),
    shareReplay(1)
  )
}

export const polarCategoryLabelsObservable = (
  computedData$: Observable<ComputedDatumGrid[][]>
): Observable<string[]> => {
  return computedData$.pipe(
    map(data => {
      if (!data.length) return []
      // 找出類別數量最多的列，依 categoryIndex 收集標籤
      let maxCat = 0
      for (const row of data) {
        for (const d of row) {
          if (d && d.categoryIndex + 1 > maxCat) {
            maxCat = d.categoryIndex + 1
          }
        }
      }
      const labels = new Array<string>(maxCat).fill('')
      for (const row of data) {
        for (const d of row) {
          if (d && d.categoryIndex >= 0 && !labels[d.categoryIndex]) {
            labels[d.categoryIndex] = d.category
          }
        }
      }
      return labels
    }),
    shareReplay(1)
  )
}

export const polarSeriesLabelsObservable = (
  computedData$: Observable<ComputedDatumGrid[][]>
): Observable<string[]> => {
  return computedData$.pipe(
    map(data => data.map(row => row[0]?.series ?? '').filter(Boolean)),
    shareReplay(1)
  )
}

export const polarShownLayersObservable = ({
  plugins$,
  polarPlotId
}: {
  plugins$: Observable<readonly PluginInfo[]>
  polarPlotId: string
}): Observable<string[]> => {
  return plugins$.pipe(
    map(plugins => {
      const self = plugins.find(
        p => (p.shared as { polarPlotId?: string } | undefined)?.polarPlotId === polarPlotId
      )
      return self ? [...self.shownLayers] : []
    }),
    distinctUntilChanged((a, b) => a.length === b.length && a.every((v, i) => v === b[i])),
    shareReplay(1)
  )
}

export const polarStackLayoutObservable = ({
  visibleComputedData$,
  pluginParams$
}: {
  visibleComputedData$: Observable<ComputedDatumGrid[][]>
  pluginParams$: Observable<PolarPlotPluginParams>
}): Observable<StackLayout> => {
  const stackOptions$ = pluginParams$.pipe(
    map(p => ({
      normalize: p.stackNormalize,
      offset: p.stackOffset,
      groups: p.stackGroups
    })),
    distinctUntilChanged(
      (a, b) =>
        a.normalize === b.normalize &&
        a.offset === b.offset &&
        a.groups === b.groups
    )
  )

  return combineLatest({
    visibleData: visibleComputedData$,
    options: stackOptions$
  }).pipe(
    debounceTime(0),
    map(({ visibleData, options }) => calcStackLayout(visibleData, options)),
    shareReplay(1)
  )
}

export const polarUnstackedDomainObservable = ({
  visibleComputedData$,
  pluginParams$
}: {
  visibleComputedData$: Observable<ComputedDatumGrid[][]>
  pluginParams$: Observable<PolarPlotPluginParams>
}): Observable<[number, number]> => {
  const scaleDomain$ = pluginParams$.pipe(
    map(p => p.valueScale.scaleDomain),
    distinctUntilChanged((a, b) => a[0] === b[0] && a[1] === b[1])
  )
  return combineLatest({
    visibleData: visibleComputedData$,
    scaleDomain: scaleDomain$
  }).pipe(
    debounceTime(0),
    map(({ visibleData, scaleDomain }) => {
      const extent = getMinMaxValue<'grid'>(visibleData.flat())
      return computePolarValueDomain(extent, scaleDomain)
    }),
    shareReplay(1)
  )
}

export const polarStackedDomainObservable = ({
  visibleComputedData$,
  stackLayout$,
  pluginParams$
}: {
  visibleComputedData$: Observable<ComputedDatumGrid[][]>
  stackLayout$: Observable<StackLayout>
  pluginParams$: Observable<PolarPlotPluginParams>
}): Observable<[number, number]> => {
  const scaleConfig$ = pluginParams$.pipe(
    map(p => ({
      scaleDomain: p.valueScale.scaleDomain,
      normalized: p.stackNormalize || p.stackOffset === 'expand'
    })),
    distinctUntilChanged(
      (a, b) =>
        a.scaleDomain[0] === b.scaleDomain[0] &&
        a.scaleDomain[1] === b.scaleDomain[1] &&
        a.normalized === b.normalized
    )
  )

  return combineLatest({
    visibleData: visibleComputedData$,
    stackLayout: stackLayout$,
    config: scaleConfig$
  }).pipe(
    debounceTime(0),
    map(({ visibleData, stackLayout, config }) => {
      const extent = getStackExtent(visibleData, stackLayout.data)
      return computePolarValueDomain(extent, config.scaleDomain, {
        normalized: config.normalized
      })
    }),
    shareReplay(1)
  )
}

export const polarGeometryObservable = ({
  layout$,
  pluginParams$,
  isRadarMode$
}: {
  layout$: Observable<Layout>
  pluginParams$: Observable<PolarPlotPluginParams>
  isRadarMode$: Observable<boolean>
}): Observable<PolarGeometry> => {
  const angleRadius$ = pluginParams$.pipe(
    map(p => ({
      startAngle: p.startAngle,
      endAngle: p.endAngle,
      innerRadius: p.innerRadius,
      outerRadius: p.outerRadius
    })),
    distinctUntilChanged(
      (a, b) =>
        a.startAngle === b.startAngle &&
        a.endAngle === b.endAngle &&
        a.innerRadius === b.innerRadius &&
        a.outerRadius === b.outerRadius
    )
  )

  return combineLatest({
    layout: layout$,
    cfg: angleRadius$,
    isRadarMode: isRadarMode$
  }).pipe(
    debounceTime(0),
    map(({ layout, cfg, isRadarMode }) => {
      const innerRatio = cfg.innerRadius === 'auto'
        ? (isRadarMode ? 0 : 0.22)
        : cfg.innerRadius
      return computePolarGeometry(layout, {
        startAngle: cfg.startAngle,
        endAngle: cfg.endAngle,
        innerRadiusRatio: innerRatio,
        outerRadiusRatio: cfg.outerRadius
      })
    }),
    shareReplay(1)
  )
}
