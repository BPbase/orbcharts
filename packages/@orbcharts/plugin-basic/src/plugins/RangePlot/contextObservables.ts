import * as d3 from 'd3'
import {
  combineLatest,
  distinctUntilChanged,
  debounceTime,
  map,
  Observable
} from 'rxjs'
import type { ModelDataMultivariate } from '@orbcharts/core'
import type { ComputedDatumMultivariate } from '../../types/ComputedData'
import type { ValueAxis } from '../../types/PluginParams'
import type { Layout, ContainerPositionScaled } from '../../types/PluginParams'
import type { ContainerSize, TransformData } from '../../types/Common'
import type { RangePlotPluginParams, RangePlotCategoryAxis, RangePlotPosition } from './types'
import { createValueToAxisScale } from '../../utils/d3Scale'
import type { CategoryListItem } from '../../utils/categoryList'

// 類別數：最大的 categoryIndex + 1
const getCategoryCount = (data: ComputedDatumMultivariate[][]) =>
  data.reduce((max, series) => series.reduce((m, d) => Math.max(m, d.categoryIndex + 1), max), 0)

// ---- series computed data ----

export const multivariateComputedDataObservable = ({
  selectedSeriesData$,
  pluginParams$
}: {
  selectedSeriesData$: Observable<ModelDataMultivariate>
  pluginParams$: Observable<RangePlotPluginParams>
}): Observable<ComputedDatumMultivariate[][]> => {
  // 只依賴會影響資料計算的欄位（visibleFilter），避免 styles 之類的樣式更新
  // 也觸發整份資料重新計算，造成不必要的重繪與動畫
  const visibleFilter$ = pluginParams$.pipe(
    map(pluginParams => pluginParams.visibleFilter),
    distinctUntilChanged()
  )
  return combineLatest({
    selectedSeriesData: selectedSeriesData$,
    visibleFilter: visibleFilter$
  }).pipe(
    debounceTime(0),
    map(({ selectedSeriesData, visibleFilter }) => {
      return selectedSeriesData.map(seriesData =>
        seriesData.map((datum, index) => {
          const computed: ComputedDatumMultivariate = { ...datum, visible: true }
          computed.visible = visibleFilter ? Boolean(visibleFilter(computed)) : true
          return computed
        })
      )
    })
  )
}

export const seriesLabelsObservable = ({
  computedData$
}: {
  computedData$: Observable<ComputedDatumMultivariate[][]>
}) => {
  return computedData$.pipe(
    map(data =>
      data
        .filter(series => series.length)
        .map(series => series[0].series)
    ),
    distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b))
  )
}

export const seriesVisibleComputedDataObservable = ({
  computedData$
}: {
  computedData$: Observable<ComputedDatumMultivariate[][]>
}) => {
  return computedData$.pipe(
    map(data =>
      data
        .map(d => d.filter(_d => _d.visible == true))
        .filter(d => d.length)
    )
  )
}

// RangePlot always uses a single container (no separateSeries)
export const seriesContainerPositionObservable = ({
  computedData$
}: {
  computedData$: Observable<ComputedDatumMultivariate[][]>
}): Observable<ContainerPositionScaled[]> => {
  return computedData$.pipe(
    debounceTime(0),
    map(computedData => {
      const singlePos: ContainerPositionScaled = {
        slotIndex: 0,
        rowIndex: 0,
        columnIndex: 0,
        translate: [0, 0] as [number, number],
        scale: [1, 1] as [number, number]
      }
      if (computedData.length === 0) {
        return [singlePos]
      }
      return computedData.map(() => singlePos)
    })
  )
}

// ---- category (X axis) scale ----

// category count → category domain extent
export const categoryScaleDomainValueObservable = ({
  computedData$,
  categoryAxis$
}: {
  computedData$: Observable<ComputedDatumMultivariate[][]>
  categoryAxis$: Observable<RangePlotCategoryAxis>
}): Observable<[number, number]> => {
  return combineLatest({
    computedData: computedData$,
    categoryAxis: categoryAxis$
  }).pipe(
    debounceTime(0),
    map(data => {
      const categoryAxis = data.categoryAxis
      // 類別數 - 1（依 categoryIndex，series 模型不補空資料，不能只看第一個 series）
      const categoryMax = Math.max(0, getCategoryCount(data.computedData) - 1)
      const categoryScaleDomainMin = categoryAxis.scaleDomain[0] - categoryAxis.scalePadding
      const categoryScaleDomainMax = categoryAxis.scaleDomain[1] === 'max'
        ? categoryMax + categoryAxis.scalePadding
        : (categoryAxis.scaleDomain[1] as number) + categoryAxis.scalePadding
      return [categoryScaleDomainMin, categoryScaleDomainMax] as [number, number]
    })
  )
}

// categoryIndex → X pixel (horizontal category axis, 0…layout.width)
// When position='right', the axes are mirrored (rotateY(180)), so we reverse
// the range so that category 0 appears on the right side, matching the axes.
export const ordinalScaleObservable = ({
  computedData$,
  categoryScaleDomainValue$,
  layout$,
  position$
}: {
  computedData$: Observable<ComputedDatumMultivariate[][]>
  categoryScaleDomainValue$: Observable<[number, number]>
  layout$: Observable<Layout>
  position$: Observable<RangePlotPosition>
}): Observable<d3.ScaleLinear<number, number>> => {
  return combineLatest({
    computedData: computedData$,
    categoryScaleDomainValue: categoryScaleDomainValue$,
    layout: layout$,
    position: position$
  }).pipe(
    debounceTime(0),
    map(data => {
      const categoryEndIndex = Math.max(0, getCategoryCount(data.computedData) - 1)
      return createValueToAxisScale({
        maxValue: categoryEndIndex,
        minValue: 0,
        axisWidth: data.layout.width,   // category axis is horizontal; use width
        scaleDomain: data.categoryScaleDomainValue,
        scaleRange: [0, 1],
        reverse: data.position === 'right'  // mirror X to align with rotateY(180) axes flip
      })
    })
  )
}

// ---- axes size & transform ----
// gridAxesSize: standard orientation - width = layout.width, height = layout.height

export const gridAxesSizeObservable = ({
  layout$
}: {
  layout$: Observable<Layout>
}): Observable<ContainerSize> => {
  return layout$.pipe(
    map(layout => ({ width: layout.width, height: layout.height })),
    distinctUntilChanged((a, b) => a.width === b.width && a.height === b.height)
  )
}

export const gridAxesContainerSizeObservable = ({
  gridAxesSize$
}: {
  gridAxesSize$: Observable<ContainerSize>
}): Observable<ContainerSize> => {
  return gridAxesSize$
}

// categoryAxis='bottom' + valueAxis='left'|'right', same rotateX(180) flip as GridPlot
// This flip makes value scale go from bottom (small) to top (large) visually.
export const gridAxesTransformObservable = ({
  layout$,
  position$
}: {
  layout$: Observable<Layout>
  position$: Observable<RangePlotPosition>
}): Observable<TransformData> => {
  return combineLatest({ layout: layout$, position: position$ }).pipe(
    map(({ layout, position }) => {
      const rotateX = 180
      const rotate = 0
      if (position === 'left') {
        // value axis on LEFT: translate(0, height) rotateX(180)
        const translateX = 0
        const translateY = layout.height
        return {
          translate: [translateX, translateY] as [number, number],
          scale: [1, 1] as [number, number],
          rotate,
          rotateX,
          rotateY: 0,
          value: `translate(${translateX}px, ${translateY}px) rotate(${rotate}deg) rotateX(${rotateX}deg) rotateY(0deg)`
        }
      } else {
        // position === 'right': value axis on RIGHT: translate(width, height) rotateX(180) rotateY(180)
        const translateX = layout.width
        const translateY = layout.height
        return {
          translate: [translateX, translateY] as [number, number],
          scale: [1, 1] as [number, number],
          rotate,
          rotateX,
          rotateY: 180,
          value: `translate(${translateX}px, ${translateY}px) rotate(${rotate}deg) rotateX(${rotateX}deg) rotateY(180deg)`
        }
      }
    })
  )
}

export const gridAxesReverseTransformObservable = ({
  gridAxesTransform$
}: {
  gridAxesTransform$: Observable<TransformData>
}): Observable<TransformData> => {
  return gridAxesTransform$.pipe(
    map(d => {
      const translate: [number, number] = [0, 0]
      const scale: [number, number] = [1, 1]
      const rotate = d.rotate * -1
      const rotateX = d.rotateX * -1
      const rotateY = d.rotateY * -1
      return {
        translate,
        scale,
        rotate,
        rotateX,
        rotateY,
        value: `translate(${translate[0]}px, ${translate[1]}px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) rotate(${rotate}deg)`
      }
    })
  )
}

// ---- value (local Y / screen X) scale ----

// Filters visible data within the current zoom domain (by categoryIndex)
export const filteredMinMaxValueObservable = ({
  computedData$,
  categoryScaleDomainValue$,
  valueDimensions$
}: {
  computedData$: Observable<ComputedDatumMultivariate[][]>
  categoryScaleDomainValue$: Observable<[number, number]>
  // 數值軸使用的維度索引；空陣列為所有維度
  valueDimensions$: Observable<number[]>
}): Observable<[number, number]> => {
  return combineLatest({
    computedData: computedData$,
    categoryScaleDomainValue: categoryScaleDomainValue$,
    valueDimensions: valueDimensions$
  }).pipe(
    map(data => {
      const [domainMin, domainMax] = data.categoryScaleDomainValue
      const useAll = !data.valueDimensions.length
      let min = Infinity
      let max = -Infinity
      data.computedData.forEach(series => series.forEach(d => {
        if (d.visible != true || d.categoryIndex < domainMin || d.categoryIndex > domainMax) return
        d.multivariate.forEach(dimension => {
          if (dimension.value == null || (!useAll && !data.valueDimensions.includes(dimension.index))) return
          min = Math.min(min, dimension.value)
          max = Math.max(max, dimension.value)
        })
      }))
      return (Number.isFinite(min) ? [min, max] : [0, 0]) as [number, number]
    })
  )
}

// value → Y pixel (vertical value axis, 0=top…layout.height=bottom)
// reverse: true so higher value → smaller Y (higher on screen = bubble floats up)
// Note: BaseValueAxis creates its own internal scale without reverse; the rotateX(180deg)
// transform in gridAxesTransform makes the axis visually consistent with reverse:true here.
export const valueScaleObservable = ({
  filteredMinMaxValue$,
  valueAxis$,
  layout$
}: {
  filteredMinMaxValue$: Observable<[number, number]>
  valueAxis$: Observable<ValueAxis>
  layout$: Observable<Layout>
}): Observable<d3.ScaleLinear<number, number>> => {
  return combineLatest({
    filteredMinMaxValue: filteredMinMaxValue$,
    valueAxis: valueAxis$,
    layout: layout$
  }).pipe(
    debounceTime(0),
    map(data => {
      const [minValue, maxValue] = data.filteredMinMaxValue
      return createValueToAxisScale({
        maxValue,
        minValue,
        axisWidth: data.layout.height,  // value axis is vertical; use height
        scaleDomain: data.valueAxis.scaleDomain,
        scaleRange: data.valueAxis.scaleRange,
        reverse: true  // bubbles float up: higher value = higher on screen
      })
    })
  )
}

// 類別名稱（依 categoryIndex，所有 series 的類別）
export const categoryLabelsObservable = ({
  categoryList$
}: {
  categoryList$: Observable<CategoryListItem[]>
}): Observable<string[]> => {
  return categoryList$.pipe(
    map(list => list.map(item => item.label)),
    distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b))
  )
}

