import { gridViewportUpdates, trackPanDomain } from '../../utils/directPan'
import { scaleLinear } from 'd3'
import type { GridCategoryScale } from '../../utils/continuousTime'
import { centerStackSeries } from './specialLayout'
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
  Observable,
  iif,
  of
} from 'rxjs'
import type {
  PluginInfo,
  ModelDatumGrid,
  ModelDataGrid,
  // DataFormatterTypeMap,
  // ContainerPosition,
  // Layout
} from '@orbcharts/core'
import type { ComputedData, ComputedDatumGrid } from '../../types/ComputedData'
import type { ComputedLayoutDatumGrid, ComputedAxesDataGrid, GridPlotPluginParams } from './types'
import type { ValueAxis, ReversibleCategoryAxis, AxisPosition, AxisDirection } from '../../types/PluginParams'
import type { Layout, ContainerPosition, ContainerPositionScaled } from '../../types/PluginParams'
// import { getMinMaxGrid } from '../../utils/orbchartsUtils'
import { createValueToAxisScale, createLabelToAxisScale, createAxisToLabelIndexScale } from '../../utils/d3Scale'
import { calcContainerPositionScaled } from '../../utils/orbchartsUtils'
import { getMinMaxValue } from '../../utils/orbchartsUtils'
import { calcContainerPosition } from '../../utils/orbchartsUtils'
import { ContainerSize, TransformData } from '../..'
import type { ComputedStackedAxesDataGrid } from './types'
import type { StackLayout } from '../../utils/stackLayout'
import { calcStackLayout, calcUnstackedLayout, getStackExtent, toSymmetricExtent } from '../../utils/stackLayout'
import { resolveNumberFormatParams } from '../../utils/format'

// ---- helper functions ----

export function isDirectionHorizontal (direction: AxisDirection): boolean {
  return direction === 'left-right' || direction === 'right-left'
}

export function getCategoryAxisPositionFromDirection (direction: AxisDirection): AxisPosition {
  switch (direction) {
    case 'bottom-up': return 'bottom'
    case 'top-down': return 'top'
    case 'left-right': return 'left'
    case 'right-left': return 'right'
    default: return 'bottom'
  }
}

export function getValueAxisPositionFromDirection (direction: AxisDirection, opposite: boolean): AxisPosition {
  const isHorizontal = isDirectionHorizontal(direction)
  if (isHorizontal) {
    return opposite ? 'bottom' : 'top'
  } else {
    return opposite ? 'right' : 'left'
  }
}

const VALUE_AXIS_LAYER_NAMES = ['ValueAxis', 'StackedValueAxis']

// 解析數值軸 opposite 參數（'auto' 時依同一張圖中其他 GridPlot 決定）
// 'auto' 規則：同一張圖中「有顯示數值軸的 GridPlot」裡，自己的 datasetIndex 為最大、
// 且大於其中最小者時置於對側；否則置於原側。
// （只有一個 GridPlot、或多個 GridPlot 使用相同 datasetIndex 時皆不會置於對側）
export const valueAxisOppositeObservable = ({ pluginName, opposite$, pluginParams$, plugins$ }: {
  pluginName: string
  opposite$: Observable<boolean | 'auto'>
  pluginParams$: Observable<GridPlotPluginParams>
  plugins$: Observable<readonly PluginInfo[]>
}): Observable<boolean> => {
  const datasetIndex$ = pluginParams$.pipe(
    map(params => params.datasetIndex),
    distinctUntilChanged()
  )
  // 其他（含自己）有顯示數值軸的 GridPlot 的 datasetIndex
  const valueAxisDatasetIndexes$ = plugins$.pipe(
    map(plugins => plugins
      .filter(plugin => plugin.name === pluginName
        && plugin.shownLayers.some(layerName => VALUE_AXIS_LAYER_NAMES.includes(layerName)))
      .map(plugin => (plugin.params.datasetIndex ?? 0) as number)
    )
  )

  return opposite$.pipe(
    switchMap(opposite => {
      if (opposite !== 'auto') {
        return of(opposite)
      }
      return combineLatest({
        datasetIndex: datasetIndex$,
        datasetIndexes: valueAxisDatasetIndexes$
      }).pipe(
        debounceTime(0),
        map(({ datasetIndex, datasetIndexes }) => {
          if (datasetIndexes.length === 0) {
            return false
          }
          const max = Math.max(...datasetIndexes)
          const min = Math.min(...datasetIndexes)
          return datasetIndex === max && datasetIndex > min
        })
      )
    }),
    distinctUntilChanged()
  )
}

export const gridComputedDataObservable = ({ selectedGridData$, pluginParams$ }: {
  selectedGridData$: Observable<ModelDataGrid>
  pluginParams$: Observable<GridPlotPluginParams>
}): Observable<ComputedDatumGrid[][]> => {
  // 只依賴會影響資料計算的欄位（visibleFilter），避免 styles 之類的樣式更新
  // 也觸發整份資料重新計算，造成不必要的重繪與動畫
  const visibleFilter$ = pluginParams$.pipe(
    map(pluginParams => pluginParams.visibleFilter),
    distinctUntilChanged()
  )
  return combineLatest({
    selectedGridData: selectedGridData$,
    visibleFilter: visibleFilter$
  }).pipe(
    debounceTime(0),
    map(({ selectedGridData, visibleFilter }) => {
      return selectedGridData
        .map((data) => {
          return data.map((datum, index) => {
            return {
              ...datum,
              visible: visibleFilter ? Boolean(visibleFilter(datum)) : true,
            }
          })
        })
      })
  )
}

// 未篩選category範圍前的category scale（ * 不受到dataFormatter設定影響）
function createOriginCategoryScale (categoryAmount: number, direction: AxisDirection, layout: Layout) {
  const categoryAxisWidth = isDirectionHorizontal(direction)
    ? layout.height
    : layout.width
  const categoryEndIndex = categoryAmount > 0 ? categoryAmount - 1 : 0
  const categoryScale: d3.ScaleLinear<number, number> = createValueToAxisScale({
    maxValue: categoryEndIndex,
    minValue: 0,
    axisWidth: categoryAxisWidth,
    scaleDomain: [0, categoryEndIndex], // 不使用dataFormatter設定
    scaleRange: [0, 1] // 不使用dataFormatter設定
  })

  return categoryScale
}

// 未篩選category範圍及visible前的value scale（ * 不受到dataFormatter設定影響）
function createOriginValueScale ([min, max]: [number, number], direction: AxisDirection, layout: Layout) {
  const valueAxisWidth = isDirectionHorizontal(direction)
    ? layout.width
    : layout.height

  let minValue = min
  let maxValue = max
  if (minValue === maxValue && maxValue === 0) {
    // 避免最大及最小值相同造成無法計算scale
    maxValue = 1
  }

  const valueScale: d3.ScaleLinear<number, number> = createValueToAxisScale({
    maxValue,
    minValue,
    axisWidth: valueAxisWidth,
    scaleDomain: ['auto', 'auto'], // 不使用dataFormatter設定
    scaleRange: [0, 1] // 不使用dataFormatter設定
  })

  return valueScale
}

/**
 * mirrorSeries 指定的 series 數值改為負值（只用於計算座標與數值範圍，資料本身的 value 不變，Tooltip 仍顯示原始數值）
 */
export const signedComputedDataObservable = ({ computedData$, mirrorSeries$ }: {
  computedData$: Observable<ComputedDatumGrid[][]>
  mirrorSeries$: Observable<string[]>
}): Observable<ComputedDatumGrid[][]> => {
  return combineLatest({
    computedData: computedData$,
    mirrorSeries: mirrorSeries$
  }).pipe(
    debounceTime(0),
    map(({ computedData, mirrorSeries }) => {
      if (!mirrorSeries.length) {
        return computedData
      }
      const mirrorSet = new Set(mirrorSeries)
      return computedData.map(series => series.map(datum => {
        return mirrorSet.has(datum.series) && datum.value != null
          ? { ...datum, value: -datum.value }
          : datum
      }))
    })
  )
}

export const gridComputedAxesDataObservable = ({ computedData$, signedComputedData$, categoryAxis$, valueAxis$, direction$, layout$ }: {
  computedData$: Observable<ComputedDatumGrid[][]>
  // 計算座標用的數值（mirrorSeries 的 series 為負值）；未提供時使用 computedData$
  signedComputedData$?: Observable<ComputedDatumGrid[][]>
  categoryAxis$: Observable<GridCategoryScale>
  valueAxis$: Observable<ValueAxis>
  direction$: Observable<AxisDirection>
  layout$: Observable<Layout>
}): Observable<ComputedLayoutDatumGrid[][]> => {

  return combineLatest({
    computedData: computedData$,
    signedComputedData: signedComputedData$ ?? computedData$,
    categoryAxis: categoryAxis$,
    valueAxis: valueAxis$,
    direction: direction$,
    layout: layout$
  }).pipe(
    debounceTime(0),
    map(data => {
      const categoryScale = createOriginCategoryScale(data.computedData[0] ? data.computedData[0].length : 0, data.direction, data.layout)
      const valueScale = createOriginValueScale(getMinMaxValue(data.signedComputedData.flat()), data.direction, data.layout)
      const width = isDirectionHorizontal(data.direction) ? data.layout.height : data.layout.width
      const timeScale = data.categoryAxis.scaleType === 'time' ? scaleLinear().domain(data.categoryAxis.scaleDomain as [number, number])
        .range(data.categoryAxis.reverse ? [width, 0] : [0, width]) : null
      const zeroY = valueScale(0)

      return data.computedData.map((seriesData, seriesIndex) => {
        return seriesData.map((categoryDatum, categoryIndex) => {
          const signedValue = data.signedComputedData[seriesIndex]?.[categoryIndex]?.value ?? categoryDatum.value
          const axisX = timeScale
            ? timeScale(categoryDatum.categoryTime!) : categoryScale(categoryIndex)
          const axisY = valueScale(signedValue ?? 0)
          return {
            ...categoryDatum,
            axisX,
            axisY,
            axisYFromZero: axisY - zeroY
          }
        })
      })
    })
  )
}

export const gridAxesSizeObservable = ({ direction$, layout$ }: {
  direction$: Observable<AxisDirection>
  layout$: Observable<Layout>
}): Observable<{
  width: number;
  height: number;
}> => {
  return combineLatest({
    direction: direction$,
    layout: layout$
  }).pipe(
    debounceTime(0),
    map(({ direction, layout }) => {
      if (isDirectionHorizontal(direction)) {
        return { width: layout.height, height: layout.width }
      }
      return { width: layout.width, height: layout.height }
    })
  )
}

export const gridAxesContainerSizeObservable = ({ direction$, containerSize$ }: {
  containerSize$: Observable<ContainerSize>
  direction$: Observable<AxisDirection>
}): Observable<ContainerSize> => {
  return gridAxesSizeObservable({
    direction$,
    layout$: containerSize$ as Observable<Layout>
  })
}

// export const gridHighlightObservable = ({ computedData$, fullChartParams$, event$ }: {
//   computedData$: Observable<ComputedData<'grid'>>
//   fullChartParams$: Observable<ChartParams>
//   event$: Subject<any>
// }): Observable<string[]> => {
//   const datumList$ = computedData$.pipe(
//     map(d => d.flat())
//   )
//   return highlightObservable ({ datumList$, fullChartParams$, event$ })
// }

export const gridSeriesLabelsObservable = ({ computedData$ }: { computedData$: Observable<ComputedData<'grid'>> }) => {
  return computedData$.pipe(
    map(data => {
      return data
        .filter(series => series.length)
        .map(series => {
          return series[0].series
        })
    }),
    distinctUntilChanged((a, b) => {
      return JSON.stringify(a) === JSON.stringify(b)
    }),
  )
}

export const gridVisibleComputedDataObservable = ({ computedData$ }: { computedData$: Observable<ComputedData<'grid'>> }) => {
  return computedData$.pipe(
    map(data => {
      const visibleComputedData = data
        .map(d => {
          return d.filter(_d => {
            return _d.visible == true
          })
        })
        .filter(d => d.length)
      return visibleComputedData
    })
  )
}

export const gridVisibleComputedAxesDataObservable = ({ computedAxesData$ }: { computedAxesData$: Observable<ComputedAxesDataGrid> }) => {
  return computedAxesData$.pipe(
    map(data => {
      const visibleComputedData = data
        .map(d => {
          return d.filter(_d => {
            return _d.visible == true
          })
        })
        .filter(d => d.length)
      return visibleComputedData
    })
  )
}

// 所有container位置（對應series）
export const gridContainerPositionObservable = ({ selectedGridData$, pluginParams$, layout$ }: {
  selectedGridData$: Observable<ModelDataGrid>
  pluginParams$: Observable<GridPlotPluginParams>
  layout$: Observable<Layout>
}): Observable<ContainerPositionScaled[]> => {

  const gridContainerPosition$ = combineLatest({
    selectedGridData: selectedGridData$,
    pluginParams: pluginParams$,
    layout: layout$,
  }).pipe(
    debounceTime(0),
    map(data => {
      
      // 無資料時回傳預設container位置
      if (data.selectedGridData.length === 0) {
        const defaultPositionArr: ContainerPositionScaled[] = [
          {
            "slotIndex": 0,
            "rowIndex": 0,
            "columnIndex": 0,
            "translate": [0, 0],
            "scale": [1, 1]
          }
        ]
        return defaultPositionArr
      }
      if (data.pluginParams.separateSeries) {
        // -- 依slotIndexes計算 --
        return calcContainerPositionScaled(data.layout, data.pluginParams.container, data.selectedGridData.length)
      } else {
        // -- 無拆分 --
        const gridContainerPositionArr = calcContainerPositionScaled(data.layout, data.pluginParams.container, 1)
        return data.selectedGridData.map((d, i) => gridContainerPositionArr[0]) // 每個series相同位置
      }
    })
  )

  return gridContainerPosition$
}

// -- 堆疊（stackNormalize、stackOffset、stackGroups；計算見 utils/stackLayout.ts） --

/** 堆疊計算結果；separateSeries 時不堆疊（起點為 0），mirrorSeries 的 series 以負值堆疊 */
export const stackLayoutObservable = ({ computedData$, isSeriesSeprate$, pluginParams$ }: {
  computedData$: Observable<ComputedData<'grid'>>
  isSeriesSeprate$: Observable<boolean>
  pluginParams$: Observable<GridPlotPluginParams>
}): Observable<StackLayout> => {
  const jsonEqual = <T>(a: T, b: T) => JSON.stringify(a) === JSON.stringify(b)
  return combineLatest({
    computedData: computedData$,
    isSeriesSeprate: isSeriesSeprate$,
    center: pluginParams$.pipe(map(p => p.stackCenterSeries), distinctUntilChanged()),
    normalize: pluginParams$.pipe(map(p => p.stackNormalize), distinctUntilChanged()),
    offset: pluginParams$.pipe(map(p => p.stackOffset), distinctUntilChanged()),
    groups: pluginParams$.pipe(map(p => p.stackGroups), distinctUntilChanged(jsonEqual)),
    mirrorSeries: pluginParams$.pipe(map(p => p.mirrorSeries ?? []), distinctUntilChanged(jsonEqual))
  }).pipe(
    debounceTime(0),
    map(data => {
      const mirrorSet = new Set(data.mirrorSeries)
      const getValue = (datum: Pick<ComputedDatumGrid, 'value' | 'series'>) => mirrorSet.has(datum.series)
        ? -(datum.value as number)
        : datum.value as number
      if (data.isSeriesSeprate) {
        return calcUnstackedLayout(data.computedData, getValue)
      }
      const layout = calcStackLayout(data.computedData, {
        normalize: data.normalize,
        offset: data.offset,
        groups: data.groups,
        getValue
      })
      if (data.center != null && (data.offset === 'none' || data.offset === 'expand')) {
        centerStackSeries(layout, data.computedData, data.center)
      }
      return layout
    })
  )
}

/** 堆疊後的資料：value 為堆疊後的終點（StackedValueAxis 使用）；separateSeries 時為原始資料 */
export const computedStackedDataObservables = ({ isSeriesSeprate$, computedData$, stackLayout$ }: {
  isSeriesSeprate$: Observable<boolean>
  computedData$: Observable<ComputedData<'grid'>>
  stackLayout$: Observable<StackLayout>
}): Observable<ComputedData<'grid'>> => {
  return combineLatest({
    isSeriesSeprate: isSeriesSeprate$,
    computedData: computedData$,
    stackLayout: stackLayout$
  }).pipe(
    debounceTime(0),
    map(data => {
      if (data.isSeriesSeprate) {
        return data.computedData
      }
      return data.computedData.map((series, seriesIndex) => series.map((datum, categoryIndex) => {
        const position = data.stackLayout.data[seriesIndex]?.[categoryIndex]
        return {
          ...datum,
          value: datum.value == null ? datum.value : (position ? position.stackEnd : datum.value)
        }
      }))
    })
  )
}

/**
 * 以 0 對稱的數值範圍（有 mirrorSeries 時），並抵銷 valueScale.scaleRange 的留白，讓數值軸的 0 位於正中央：
 * 數值軸的範圍由 createValueToAxisScale 換算為 [max - (max - min) / (1 - r0), max / r1]，
 * 因此最小值取 M - (M + M / r1) * (1 - r0)，換算後為 [-M / r1, M / r1]
 */
export function toSymmetricAxisExtent (extent: [number, number], scaleRange: [number, number]): [number, number] {
  const [, m] = toSymmetricExtent(extent)
  const r0 = scaleRange?.[0] ?? 0
  const r1 = scaleRange?.[1] ?? 1
  if (!(r1 > 0) || !(r0 < 1) || m === 0) {
    return [-m, m]
  }
  return [m - (m + m / r1) * (1 - r0), m]
}

/** 類別範圍內堆疊後的數值範圍（起點與終點皆計入）；有 mirrorSeries 時以 0 對稱 */
export const filteredStackedMinMaxValueObservable = ({ computedData$, stackLayout$, categoryScaleDomainValue$, symmetric$, valueAxis$ }: {
  computedData$: Observable<ComputedData<'grid'>>
  stackLayout$: Observable<StackLayout>
  categoryScaleDomainValue$: Observable<[number, number]>
  symmetric$: Observable<boolean>
  valueAxis$: Observable<ValueAxis>
}): Observable<[number, number]> => {
  return combineLatest({
    computedData: computedData$,
    stackLayout: stackLayout$,
    categoryScaleDomainValue: categoryScaleDomainValue$,
    symmetric: symmetric$,
    valueAxis: valueAxis$
  }).pipe(
    debounceTime(0),
    map(data => {
      const extent = getStackExtent(data.computedData, data.stackLayout.data, data.categoryScaleDomainValue)
      return data.symmetric ? toSymmetricAxisExtent(extent, data.valueAxis.scaleRange) : extent
    })
  )
}

/** 堆疊後有座標的資料（座標系同 computedAxesData，但數值範圍為堆疊後的範圍；搭配 stackedGraphicTransform$） */
export const stackedAxesDataObservable = ({ computedData$, stackLayout$, direction$, layout$ }: {
  computedData$: Observable<ComputedData<'grid'>>
  stackLayout$: Observable<StackLayout>
  direction$: Observable<AxisDirection>
  layout$: Observable<Layout>
}): Observable<ComputedStackedAxesDataGrid> => {
  return combineLatest({
    computedData: computedData$,
    stackLayout: stackLayout$,
    direction: direction$,
    layout: layout$
  }).pipe(
    debounceTime(0),
    map(data => {
      const categoryScale = createOriginCategoryScale(data.computedData[0] ? data.computedData[0].length : 0, data.direction, data.layout)
      const valueScale = createOriginValueScale(getStackExtent(data.computedData, data.stackLayout.data), data.direction, data.layout)
      const zeroY = valueScale(0)
      return data.computedData.map((series, seriesIndex) => series.map((datum, categoryIndex) => {
        const position = data.stackLayout.data[seriesIndex]?.[categoryIndex] ?? { stackStart: 0, stackEnd: 0, stackGroupIndex: 0 }
        const axisY = valueScale(position.stackEnd)
        return {
          ...datum,
          axisX: categoryScale(categoryIndex),
          axisY,
          axisYFromZero: axisY - zeroY,
          axisYStart: valueScale(position.stackStart),
          stackStart: position.stackStart,
          stackEnd: position.stackEnd,
          stackGroupIndex: position.stackGroupIndex
        }
      }))
    })
  )
}

/** 堆疊圖形群組的變形（同 gridGraphicTransformObservable，數值範圍改為堆疊後的範圍） */
export const stackedGraphicTransformObservable = ({ computedData$, stackLayout$, categoryScaleDomainValue$, filteredStackedMinMaxValue$, categoryAxis$, valueAxis$, direction$, layout$ }: {
  computedData$: Observable<ComputedData<'grid'>>
  stackLayout$: Observable<StackLayout>
  categoryScaleDomainValue$: Observable<[number, number]>
  filteredStackedMinMaxValue$: Observable<[number, number]>
  categoryAxis$: Observable<GridCategoryScale>
  valueAxis$: Observable<ValueAxis>
  direction$: Observable<AxisDirection>
  layout$: Observable<Layout>
}): Observable<TransformData> => {
  return combineLatest({
    computedData: computedData$,
    stackLayout: stackLayout$,
    categoryScaleDomainValue: categoryScaleDomainValue$,
    filteredStackedMinMaxValue: filteredStackedMinMaxValue$,
    categoryAxis: categoryAxis$,
    valueAxis: valueAxis$,
    direction: direction$,
    layout: layout$
  }).pipe(
    debounceTime(0),
    map(data => calcGridDataAreaTransform({
      categoryAmount: data.computedData[0] ? data.computedData[0].length : 0,
      originMinMax: getStackExtent(data.computedData, data.stackLayout.data),
      categoryAxis: data.categoryAxis,
      valueAxis: data.valueAxis,
      direction: data.direction,
      categoryScaleDomainValue: data.categoryScaleDomainValue,
      filteredMinMaxValue: data.filteredStackedMinMaxValue,
      width: data.layout.width,
      height: data.layout.height
    }))
  )
}

export const categoryScaleDomainValueObservable = ({ selectedGridData$, categoryAxis$ }: {
  selectedGridData$: Observable<ModelDataGrid>
  categoryAxis$: Observable<GridCategoryScale>
}): Observable<[number, number]> => {
  return combineLatest({
    selectedGridData: selectedGridData$,
    categoryAxis: categoryAxis$
  }).pipe(
    debounceTime(0),
    map(data => {
      const categoryAxis = data.categoryAxis
      const categoryMin = 0
      const categoryMax = data.selectedGridData[0] ? data.selectedGridData[0].length - 1 : 0
      // const categoryScaleDomainMin = categoryAxis.scaleDomain[0] === 'min'
      //   ? categoryMin - categoryAxis.scalePadding
      //   : categoryAxis.scaleDomain[0] as number - categoryAxis.scalePadding
      const categoryScaleDomainMin = categoryAxis.scaleDomain[0] - categoryAxis.scalePadding
      const categoryScaleDomainMax = categoryAxis.scaleDomain[1] === 'max'
        ? categoryMax + categoryAxis.scalePadding
        : categoryAxis.scaleDomain[1] as number + categoryAxis.scalePadding
      
      return [categoryScaleDomainMin, categoryScaleDomainMax]
    })
  )
}

export const filteredMinMaxValueObservable = ({ computedData$, categoryScaleDomainValue$, symmetric$, valueAxis$, timeMode$ = of(false) }: {
  timeMode$?: Observable<boolean>
  computedData$: Observable<ComputedData<'grid'>>
  // fullDataFormatter$: Observable<DataFormatterTypeMap<'grid'>>
  categoryScaleDomainValue$: Observable<[number, number]>
  // 是否以 0 對稱（有 mirrorSeries 時）
  symmetric$?: Observable<boolean>
  // symmetric 時用於抵銷 scaleRange 的留白
  valueAxis$?: Observable<ValueAxis>
}) => {
  return combineLatest({
    computedData: computedData$,
    // fullDataFormatter: fullDataFormatter$,
    categoryScaleDomainValue: categoryScaleDomainValue$,
    timeMode: timeMode$,
    symmetric: symmetric$ ?? of(false),
    valueAxis: valueAxis$ ?? of(null)
  }).pipe(
    map(data => {
      const filteredData = data.computedData.map((d, i) => {
        return d.filter((_d, _i) => {
          const coordinate = data.timeMode ? _d.categoryTime! : _i
          return coordinate >= data.categoryScaleDomainValue[0] && coordinate <= data.categoryScaleDomainValue[1] && _d.visible == true
        })
      })
    
      const visible = filteredData.flat()
      // 視窗落在兩個樣本之間時仍要看得到穿越空檔的折線。
      const filteredMinMax = getMinMaxValue(data.timeMode && !visible.length ? data.computedData.flat() : visible)
      // if (filteredMinMax[0] === filteredMinMax[1]) {
      //   filteredMinMax[0] = filteredMinMax[1] - 1 // 避免最大及最小值相同造成無法計算scale
      // }
      if (!data.symmetric) {
        return filteredMinMax
      }
      return data.valueAxis
        ? toSymmetricAxisExtent(filteredMinMax, data.valueAxis.scaleRange)
        : toSymmetricExtent(filteredMinMax)
    }),
  )
}

export const gridAxesTransformObservable = ({ direction$, opposite$, layout$ }: {
  direction$: Observable<AxisDirection>
  opposite$: Observable<boolean>
  layout$: Observable<Layout>
}): Observable<TransformData> => {

  function calcAxesTransform ({ direction, opposite, width, height }: {
    direction: AxisDirection
    opposite: boolean
    width: number
    height: number
  }): TransformData {
    let translateX = 0
    let translateY = 0
    let rotate = 0
    let rotateX = 0
    let rotateY = 0

    if (direction === 'bottom-up') {
      rotateX = 180
      translateY = height
      if (opposite) {
        rotateY = 180
        translateX = width
      }
    } else if (direction === 'top-down') {
      if (opposite) {
        rotateY = 180
        translateX = width
      }
    } else if (direction === 'left-right') {
      rotate = -90
      if (opposite) {
        // valueAxis at bottom
        translateY = height
      } else {
        // valueAxis at top
        rotateY = 180
      }
    } else if (direction === 'right-left') {
      rotate = -90
      rotateX = 180
      translateX = width
      if (opposite) {
        // valueAxis at bottom
        translateY = height
      } else {
        // valueAxis at top
        rotateY = 180
      }
    } else {
      // 預設 bottom-up
      rotateX = 180
      translateY = height
    }

    return {
      translate: [translateX, translateY],
      scale: [1, 1],
      rotate,
      rotateX,
      rotateY,
      value: `translate(${translateX}px, ${translateY}px) rotate(${rotate}deg) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`
    }
  }

  return combineLatest({
    direction: direction$,
    opposite: opposite$,
    layout: layout$
  }).pipe(
    debounceTime(0),
    map(data => calcAxesTransform({
      direction: data.direction,
      opposite: data.opposite,
      width: data.layout.width,
      height: data.layout.height
    }))
  )
}

export const gridAxesReverseTransformObservable = ({ gridAxesTransform$ }: {
  gridAxesTransform$: Observable<TransformData>
}): Observable<TransformData> => {
  return gridAxesTransform$.pipe(
    map(d => {
      // const translate: [number, number] = [d.translate[0] * -1, d.translate[1] * -1]
      const translate: [number, number] = [0, 0] // 無需逆轉
      const scale: [number, number] = [1 / d.scale[0], 1 / d.scale[1]]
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
    }),
  )
}

// 圖形群組的變形：把「未篩選前的座標」（originMinMax 對應整個軸長）縮放到目前類別範圍與數值軸範圍
function calcGridDataAreaTransform ({ categoryAmount, originMinMax, categoryAxis, valueAxis, direction, categoryScaleDomainValue, filteredMinMaxValue, width, height }: {
  categoryAmount: number
  originMinMax: [number, number]
  categoryAxis: GridCategoryScale
  valueAxis: ValueAxis
  direction: AxisDirection
  categoryScaleDomainValue: [number, number],
  filteredMinMaxValue: [number, number],
  width: number
  height: number
}): TransformData {
  let translateX = 0
  let translateY = 0
  let scaleX = 0
  let scaleY = 0

  const isHorizontal = isDirectionHorizontal(direction)

  // -- categoryScale --
  const categoryAxisWidth = isHorizontal ? height : width
  const categoryMin = 0
  const categoryMax = categoryAmount > 0 ? categoryAmount - 1 : 0
  
  const categoryScale: d3.ScaleLinear<number, number> = createValueToAxisScale({
    maxValue: categoryMax,
    minValue: categoryMin,
    axisWidth: categoryAxisWidth,
    scaleDomain: categoryScaleDomainValue,
    scaleRange: [0, 1],
    reverse: categoryAxis.reverse
  })

  // -- translateX, scaleX --
  const rangeMinX = categoryScale(categoryMin)
  const rangeMaxX = categoryScale(categoryMax)
  if (categoryMin == categoryMax) {
    // 當category只有一個
    translateX = 0
    scaleX = 1
  } else {
    translateX = rangeMinX
    const gWidth = rangeMaxX - rangeMinX
    scaleX = gWidth / categoryAxisWidth
  }

  if (categoryAxis.scaleType === 'time') {
    translateX = 0
    scaleX = 1
  }
  // -- valueScale --
  const filteredMin = filteredMinMaxValue[0]
  let filteredMax = filteredMinMaxValue[1]
  if (filteredMin === filteredMax && filteredMax === 0) {
    filteredMax = 1 // 避免最大及最小值同等於 0 造成無法計算scale
  }

  const valueAxisWidth = isHorizontal ? width : height

  const valueScale: d3.ScaleLinear<number, number> = createValueToAxisScale({
    maxValue: filteredMax,
    minValue: filteredMin,
    axisWidth: valueAxisWidth,
    scaleDomain: valueAxis.scaleDomain,
    scaleRange: valueAxis.scaleRange
  })

  // -- translateY, scaleY --
  const minMax = originMinMax
  const min = minMax[0]
  let max = minMax[1]
  if (min === max && max === 0) {
    max = 1 // 避免最大及最小值同等於 0 造成無法計算scale
  }
  const rangeMinY = valueScale(minMax[0] > 0 ? 0 : minMax[0])
  const rangeMaxY = valueScale(Math.max(0, max))
  translateY = rangeMinY
  const gHeight = rangeMaxY - rangeMinY
  scaleY = gHeight / valueAxisWidth

  return {
    translate: [translateX, translateY],
    scale: [scaleX, scaleY],
    rotate: 0,
    rotateX: 0,
    rotateY: 0,
    value: `translate(${translateX}px, ${translateY}px) scale(${scaleX}, ${scaleY})`
  }
}

export const gridGraphicTransformObservable = ({ originCategoryAxis$, computedData$, categoryScaleDomainValue$, filteredMinMaxValue$, categoryAxis$, valueAxis$, direction$, layout$ }: {
  originCategoryAxis$: Observable<GridCategoryScale>
  computedData$: Observable<ComputedData<'grid'>>
  categoryScaleDomainValue$: Observable<[number, number]>
  filteredMinMaxValue$: Observable<[number, number]>
  categoryAxis$: Observable<GridCategoryScale>
  valueAxis$: Observable<ValueAxis>
  direction$: Observable<AxisDirection>
  layout$: Observable<Layout>
}): Observable<TransformData> => {
  const trackPan = trackPanDomain()
  return combineLatest({
    originAxis: originCategoryAxis$,
    computedData: computedData$,
    categoryScaleDomainValue: categoryScaleDomainValue$,
    filteredMinMaxValue: filteredMinMaxValue$,
    categoryAxis: categoryAxis$,
    valueAxis: valueAxis$,
    direction: direction$,
    layout: layout$
  }).pipe(
    debounceTime(0),
    map(data => {
      const transform = calcGridDataAreaTransform({
        categoryAmount: data.computedData[0] ? data.computedData[0].length : 0,
        originMinMax: getMinMaxValue(data.computedData.flat()),
        categoryAxis: data.categoryAxis,
        valueAxis: data.valueAxis,
        direction: data.direction,
        categoryScaleDomainValue: data.categoryScaleDomainValue,
        filteredMinMaxValue: data.filteredMinMaxValue,
        width: data.layout.width,
        height: data.layout.height
      })
      if (data.categoryAxis.scaleType === 'time') {
        const [lo, hi] = data.categoryScaleDomainValue
        const [a, b] = data.originAxis.scaleDomain as [number, number]
        if (hi > lo && b > a) {
          const width = isDirectionHorizontal(data.direction) ? data.layout.height : data.layout.width
          transform.scale[0] = (b - a) / (hi - lo)
          transform.translate[0] = width * (data.categoryAxis.reverse ? hi - b : a - lo) / (hi - lo)
          transform.value = `translate(${transform.translate[0]}px, ${transform.translate[1]}px) scale(${transform.scale[0]}, ${transform.scale[1]})`
        }
        trackPan(data.categoryAxis.scaleDomain, transform)
        gridViewportUpdates.add(transform)
      }
      return transform
    })
  )
}

export const gridGraphicReverseScaleObservable = ({ gridContainerPosition$, gridAxesTransform$, gridGraphicTransform$ }: {
  gridContainerPosition$: Observable<ContainerPositionScaled[]>
  gridAxesTransform$: Observable<TransformData>
  gridGraphicTransform$: Observable<TransformData>
}): Observable<[number, number][]> => {
  return combineLatest({
    gridContainerPosition: gridContainerPosition$,
    gridAxesTransform: gridAxesTransform$,
    gridGraphicTransform: gridGraphicTransform$,
  }).pipe(
    debounceTime(0),
    map(data => {
      if (data.gridAxesTransform.rotate == 0 || data.gridAxesTransform.rotate == 180) {
        return data.gridContainerPosition.map((series, seriesIndex) => {
          return [
            1 / data.gridGraphicTransform.scale[0] / data.gridContainerPosition[seriesIndex].scale[0],
            1 / data.gridGraphicTransform.scale[1] / data.gridContainerPosition[seriesIndex].scale[1],
          ]
        })
      } else {
        return data.gridContainerPosition.map((series, seriesIndex) => {
          // 由於有垂直的旋轉，所以外層 (container) x和y的scale要互換
          return [
            1 / data.gridGraphicTransform.scale[0] / data.gridContainerPosition[seriesIndex].scale[1],
            1 / data.gridGraphicTransform.scale[1] / data.gridContainerPosition[seriesIndex].scale[0],
          ]
        })
      }
    }),
  )
}

// -- 數值軸刻度格式（ValueAxis、StackedValueAxis 共用） --

/** 是否為百分比堆疊（stackNormalize 或 stackOffset: 'expand'，且未分開 series） */
export function isStackNormalized (params: GridPlotPluginParams): boolean {
  return !params.separateSeries && (params.stackNormalize === true || params.stackOffset === 'expand')
}

/**
 * 數值軸的 layer 參數：
 * - percentWhenNormalized：百分比堆疊且 tickFormat 為 'auto' 時改為 'percent'（StackedValueAxis）
 * - 有 mirrorSeries 時刻度顯示絕對值（反方向的 series 以負值繪製）
 * 數字格式依圖表語系解析（同 withNumberFormats）
 */
export function valueAxisParamsObservable<T extends { tickFormat: any }> ({ layerParams$, pluginParams$, locale$, percentWhenNormalized }: {
  layerParams$: Observable<T>
  pluginParams$: Observable<GridPlotPluginParams>
  locale$: Observable<string>
  percentWhenNormalized: boolean
}): Observable<T> {
  const normalized$ = pluginParams$.pipe(
    map(params => percentWhenNormalized && isStackNormalized(params)),
    distinctUntilChanged()
  )
  const mirrored$ = pluginParams$.pipe(
    map(params => (params.mirrorSeries ?? []).length > 0),
    distinctUntilChanged()
  )
  return combineLatest({
    params: layerParams$,
    normalized: normalized$,
    mirrored: mirrored$,
    locale: locale$
  }).pipe(
    map(({ params, normalized, mirrored, locale }) => {
      const source: T = normalized && params.tickFormat === 'auto'
        ? { ...params, tickFormat: 'percent' }
        : params
      const resolved = resolveNumberFormatParams(source, ['tickFormat'], locale)
      if (!mirrored || typeof resolved.tickFormat !== 'function') {
        return resolved
      }
      const format = resolved.tickFormat
      return {
        ...resolved,
        tickFormat: (value: number) => format(Math.abs(value))
      }
    }),
    shareReplay(1)
  )
}