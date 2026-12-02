import {
  shareReplay,
  of,
  map,
  filter,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  Subject,
  switchMap,
  takeUntil,
  BehaviorSubject} from 'rxjs'

import type { GridPlotExtendContext, GridPlotPluginParams, GridPlotAllLayerParams, GridPlotShared } from './types'
import type { Padding } from '../../types/PluginParams'
import { defineSVGPlugin } from '@orbcharts/core'
import { validateObject } from '@orbcharts/core'
import { DEFAULT_SERIES_PLOT_PARAMS } from './defaults'
import {
  categoryDataMapObservable,
  containerSizeObservable,
  layoutObservable,
  fontSizePxObservable,
  highlightObservable,
  seriesDataMapObservable
} from '../../utils/observables'
import { maxPadding, addPadding, isSamePadding } from '../../utils/requiredPadding'
import {
  gridComputedDataObservable,
  gridComputedAxesDataObservable,
  gridAxesSizeObservable,
  gridAxesContainerSizeObservable,
  gridSeriesLabelsObservable,
  gridVisibleComputedDataObservable,
  gridVisibleComputedAxesDataObservable,
  // isSeriesSeprateObservable,
  gridContainerPositionObservable,
  computedStackedDataObservables,
  categoryScaleDomainValueObservable,
  filteredMinMaxValueObservable,
  gridAxesTransformObservable,
  gridAxesReverseTransformObservable,
  gridGraphicTransformObservable,
  gridGraphicReverseScaleObservable,
  getCategoryAxisPositionFromDirection,
  getValueAxisPositionFromDirection,
} from './contextObservables'
import { Bar } from './layers/Bar'
import { TriangleBar } from './layers/TriangleBar'
import { CategoryGuide } from './layers/CategoryGuide'
import { CategoryAxis } from './layers/CategoryAxis'
import { CategoryZoom } from './layers/CategoryZoom'
import { Point } from './layers/Point'
import { LineArea } from './layers/LineArea'
import { Line } from './layers/Line'
import { StackedBar } from './layers/StackedBar'
import { StackedValueAxis } from './layers/StackedValueAxis'
import { ValueAxis } from './layers/ValueAxis'

// layers 傳入「建構子」，由 createPlugin 在每個 plugin 實例建立時各自實例化
//（不可在 module 層級共用 layer 單例，否則同頁多個 plugin 實例會互搶 layer）
export const GridPlot = defineSVGPlugin<
  GridPlotExtendContext,
  GridPlotPluginParams,
  GridPlotAllLayerParams
>({
  name: 'GridPlot',
  defaultParams: DEFAULT_SERIES_PLOT_PARAMS,
  layers: [Bar, TriangleBar, CategoryGuide, CategoryAxis, CategoryZoom, Point, LineArea, Line, StackedBar, StackedValueAxis, ValueAxis],
  setup: (props) => {
    
    const zoomedScaleDomain$ = new BehaviorSubject<[number, number | "max"] | undefined>(undefined)
    props.context.event$.subscribe(event => {
      if (event.eventName === 'zoom' && event.data && event.data.scaleDomain) {
        zoomedScaleDomain$.next(event.data.scaleDomain)
      }
    })

    const zoomedCategoryAxis$ = props.pluginParams$.pipe(
      map(params => params.categoryScale),
      switchMap(categoryAxis => zoomedScaleDomain$.pipe(
        map(scaleDomain => {
          if (!scaleDomain) {
            return categoryAxis
          }
          return {
            ...categoryAxis,
            scaleDomain
          }
        })
      )),
      shareReplay(1)
    )

    const valueAxis$ = props.pluginParams$.pipe(
      map(params => params.valueScale),
      shareReplay(1)
    )

    const direction$ = props.pluginParams$.pipe(
      map(params => params.direction),
      distinctUntilChanged(),
      shareReplay(1)
    )

    const categoryAxisPosition$ = direction$.pipe(
      map(direction => getCategoryAxisPositionFromDirection(direction)),
      distinctUntilChanged(),
      shareReplay(1)
    )

    // const valueAxisPosition$ = combineLatest({
    //   direction: direction$,
    //   // opposite: valueAxis$.pipe(map(va => va.opposite))
    //   opposite: of(false)
    // }).pipe(
    //   map(({ direction, opposite }) => getValueAxisPositionFromDirection(direction, opposite)),
    //   distinctUntilChanged(),
    //   shareReplay(1)
    // )

    const selectedGridData$ = combineLatest({
      gridData: props.context.gridData$,
      datasetIndex: props.pluginParams$.pipe(
        map(pluginParams => pluginParams.datasetIndex),
        distinctUntilChanged()
      )
    }).pipe(
      debounceTime(0),
      map(({ gridData, datasetIndex }) => gridData[datasetIndex]),
      distinctUntilChanged(),
      shareReplay(1)
    )

    const destroy$ = new Subject<void>()

    // -- 自動留白 --
    // 各軸 layer 回報自己需要的留白（依 layerName 保存，layer 關閉時撤回）
    const axisRequiredPaddingMap$ = new BehaviorSubject<Record<string, Padding>>({})
    const updateAxisRequiredPadding = (layerName: string, padding: Padding | null) => {
      const current = axisRequiredPaddingMap$.getValue()
      if (padding) {
        if (current[layerName] && isSamePadding(current[layerName], padding)) {
          return
        }
        axisRequiredPaddingMap$.next({ ...current, [layerName]: padding })
      } else if (current[layerName]) {
        const { [layerName]: _, ...rest } = current
        axisRequiredPaddingMap$.next(rest)
      }
    }

    // 此 GridPlot 自己的軸需要的留白
    const ownRequiredPadding$ = axisRequiredPaddingMap$.pipe(
      debounceTime(0),
      map(paddingMap => maxPadding(Object.values(paddingMap))),
      distinctUntilChanged(isSamePadding),
      shareReplay(1)
    )

    // 公開給同一張圖的其他 GridPlot（只公開「需求」而非最終 layout，避免互相觸發）
    ownRequiredPadding$.pipe(
      takeUntil(destroy$)
    ).subscribe(requiredPadding => {
      const shared: GridPlotShared = { requiredPadding }
      props.updateShared({ ...shared })
    })

    // 同一張圖所有 GridPlot 公開的需求（含自己），取各邊最大值讓繪圖區對齊
    const allGridPlotRequiredPadding$ = props.context.plugins$.pipe(
      map(plugins => maxPadding(
        plugins
          .filter(plugin => plugin.name === 'GridPlot')
          .map(plugin => (plugin.shared as Partial<GridPlotShared>)?.requiredPadding)
          .filter((padding): padding is Padding => !!padding)
      )),
      distinctUntilChanged(isSamePadding)
    )

    // 其他 Plugin（如 Legend）佔用圖表邊緣的空間，各邊取最大值
    const occupiedPadding$ = props.context.plugins$.pipe(
      map(plugins => maxPadding(
        plugins
          .map(plugin => (plugin.shared as { occupiedPadding?: Padding })?.occupiedPadding)
          .filter((padding): padding is Padding => !!padding)
      )),
      distinctUntilChanged(isSamePadding)
    )

    // 實際使用的留白：使用者設定的 padding 為最小值；
    // 不足時以「邊緣被佔用的空間 + 軸需要的空間」為準（軸位於 Legend 內側，兩者相加）
    const padding$ = combineLatest({
      padding: props.pluginParams$.pipe(
        map(pluginParams => pluginParams.styles.padding)
      ),
      ownRequiredPadding: ownRequiredPadding$,
      allGridPlotRequiredPadding: allGridPlotRequiredPadding$,
      occupiedPadding: occupiedPadding$
    }).pipe(
      debounceTime(0),
      map(data => {
        const axisPadding = maxPadding([data.ownRequiredPadding, data.allGridPlotRequiredPadding])
        return maxPadding([data.padding, addPadding(data.occupiedPadding, axisPadding)])
      }),
      distinctUntilChanged(isSamePadding)
    )

    const layout$ = layoutObservable({
      size$: props.context.size$,
      padding$
    }).pipe(
      shareReplay(1)
    )

    // combineLatest({
    //   layout: layout$,
    //   plugins: props.context.plugins$
    // }).pipe(
    //   debounceTime(0)
    // ).subscribe(data => {
    //   d3
    //     .select(props.context.svg)
    //     .selectAll(':scope > g') // 所有 layer
    //     .attr('transform', `translate(${data.layout.left}, ${data.layout.top})`)
    // })

    // const layoutSubscription = layout$.subscribe(layout => {
    //   props.svg.setAttribute('transform', `translate(${layout.left}, ${layout.top})`)
    // })

    const computedData$ = gridComputedDataObservable({
      selectedGridData$: selectedGridData$,
      pluginParams$: props.pluginParams$
    }).pipe(
      shareReplay(1)
    )

    const fontSizePx$ = fontSizePxObservable(props.context.theme$).pipe(
      shareReplay(1)
    )

    const isSeriesSeprate$ = props.pluginParams$.pipe(
      map(d => d.separateSeries),
      distinctUntilChanged(),
      shareReplay(1)
    )
    
    const gridContainerPosition$ = gridContainerPositionObservable({
      selectedGridData$: selectedGridData$,
      pluginParams$: props.pluginParams$,
      layout$: layout$,
    }).pipe(
      shareReplay(1)
    )

    const containerSize$ = containerSizeObservable({
      layout$: layout$,
      containerPosition$: gridContainerPosition$,
      container$: props.pluginParams$.pipe(
        map(d => d.container)
      )
    }).pipe(
      shareReplay(1)
    )

    const gridAxesSize$ = gridAxesSizeObservable({
      direction$,
      layout$: layout$
    }).pipe(
      shareReplay(1)
    )

    const gridAxesContainerSize$ = gridAxesContainerSizeObservable({
      direction$,
      containerSize$
    }).pipe(
      shareReplay(1)
    )

    const datumList$ = computedData$.pipe(
      map(d => d.flat())
    ).pipe(
      shareReplay(1)
    )

    const gridHighlight$ = highlightObservable({
      datumList$,
      styles$: props.pluginParams$.pipe(
        map(params => params.styles)
      ),
      event$: props.context.event$
    }).pipe(
      shareReplay(1)
    )

    const seriesLabels$ = gridSeriesLabelsObservable({
      computedData$: computedData$,
    })

    const SeriesDataMap$ = seriesDataMapObservable({
      datumList$: datumList$
    }).pipe(
      shareReplay(1)
    )

    const CategoryDataMap$ = categoryDataMapObservable({
      datumList$: datumList$
    }).pipe(
      shareReplay(1)
    )

    const computedAxesData$ = gridComputedAxesDataObservable({
      computedData$: computedData$,
      categoryAxis$: zoomedCategoryAxis$,
      valueAxis$,
      direction$,
      layout$: layout$,
    }).pipe(
      shareReplay(1)
    )

    const visibleComputedData$ = gridVisibleComputedDataObservable({
      computedData$: computedData$,
    }).pipe(
      shareReplay(1)
    )

    const visibleComputedAxesData$ = gridVisibleComputedAxesDataObservable({
      computedAxesData$: computedAxesData$,
    }).pipe(
      shareReplay(1)
    )

    const computedStackedData$ = computedStackedDataObservables({
      computedData$: computedData$,
      isSeriesSeprate$: isSeriesSeprate$
    }).pipe(
      shareReplay(1)
    )

    const categoryScaleDomainValue$ = categoryScaleDomainValueObservable({
      selectedGridData$: selectedGridData$,
      categoryAxis$: zoomedCategoryAxis$
    }).pipe(
      shareReplay(1)
    )

    const filteredMinMaxValue$ = filteredMinMaxValueObservable({
      computedData$: computedData$,
      categoryScaleDomainValue$: categoryScaleDomainValue$,
    }).pipe(
      shareReplay(1)
    )

    const filteredStackedMinMaxValue$ = filteredMinMaxValueObservable({
      computedData$: computedStackedData$,
      categoryScaleDomainValue$: categoryScaleDomainValue$,
    }).pipe(
      shareReplay(1)
    )

    const gridAxesTransform$ = gridAxesTransformObservable({
      direction$,
      // opposite$: valueAxis$.pipe(map(va => va.opposite)),
      opposite$: of(false),
      layout$: layout$
    }).pipe(
      shareReplay(1)
    )

    const gridAxesReverseTransform$ = gridAxesReverseTransformObservable({
      gridAxesTransform$
    }).pipe(
      shareReplay(1)
    )
    
    const gridGraphicTransform$ = gridGraphicTransformObservable({
      computedData$: computedData$,
      categoryScaleDomainValue$: categoryScaleDomainValue$,
      filteredMinMaxValue$: filteredMinMaxValue$,
      categoryAxis$: zoomedCategoryAxis$,
      valueAxis$,
      direction$,
      layout$: layout$
    }).pipe(
      shareReplay(1)
    )

    const gridGraphicReverseScale$ = gridGraphicReverseScaleObservable({
      gridContainerPosition$: gridContainerPosition$,
      gridAxesTransform$: gridAxesTransform$,
      gridGraphicTransform$: gridGraphicTransform$,
    }).pipe(
      shareReplay(1)
    )

    const extendsContext: GridPlotExtendContext = {
      layout$,
      computedData$,
      fontSizePx$,
      isSeriesSeprate$,
      gridContainerPosition$,
      containerSize$,
      gridAxesSize$,
      gridAxesContainerSize$,
      gridHighlight$,
      seriesLabels$,
      SeriesDataMap$,
      CategoryDataMap$,
      computedAxesData$,
      visibleComputedData$,
      visibleComputedAxesData$,
      computedStackedData$,
      categoryScaleDomainValue$,
      filteredMinMaxValue$,
      filteredStackedMinMaxValue$,
      gridAxesTransform$,
      gridAxesReverseTransform$,
      gridGraphicTransform$,
      gridGraphicReverseScale$,
      zoomedCategoryAxis$,
      categoryAxisPosition$,
      updateAxisRequiredPadding,
      // valueAxisPosition$
      // updateScaleDomain$
    }

    props.context = {
      ...props.context,
      ...extendsContext,
    }
    
    return () => {
      // layoutSubscription.unsubscribe()
      destroy$.next()
    }
  },
  validator: (params: GridPlotPluginParams) => {
    const result = validateObject(params, {
      styles: {
        toBeTypes: ['object'],
      },
      visibleFilter: {
        toBeTypes: ['Function']
      },
      // grid: {
      //   toBeTypes: ['object']
      // },
      container: {
        toBeTypes: ['object']
      },
      // seriesDirection: {
      //   toBe: '"row" | "column"',
      //   test: (value) => value === 'row' || value === 'column'
      // },
      // rowLabels: {
      //   toBeTypes: ['string[]']
      // },
      // columnLabels: {
      //   toBeTypes: ['string[]']
      // },
      valueScale: {
        toBeTypes: ['object']
      },
      categoryScale: {
        toBeTypes: ['object']
      },
      separateSeries: {
        toBeTypes: ['boolean']
      },
      datasetIndex: {
        toBeTypes: ['number']
      }
    })
    if (result.status === 'error') {
      return result
    }
    if (params.styles) {
      const stylesResult = validateObject(params.styles, {
        padding: {
          toBeTypes: ['object']
        },
        highlightTarget: {
          toBeTypes: ['string']
        },
        highlightDefault: {
          toBeTypes: ['string', 'null']
        },
        unhighlightedOpacity: {
          toBeTypes: ['number']
        },
        transitionDuration: {
          toBeTypes: ['number']
        },
        transitionEase: {
          toBeTypes: ['string']
        }
      })
      if (stylesResult.status === 'error') {
        return stylesResult
      }
      if (params.styles.padding) {
        const paddingResult = validateObject(params.styles.padding, {
          top: {
            toBeTypes: ['number']
          },
          right: {
            toBeTypes: ['number']
          },
          bottom: {
            toBeTypes: ['number']
          },
          left: {
            toBeTypes: ['number']
          }
        })
        if (paddingResult.status === 'error') {
          return paddingResult
        }
      }
    }
    if (params.container) {
      const containerResult = validateObject(params.container, {
        columnAmount: {
          toBeTypes: ['number']
        },
        rowAmount: {
          toBeTypes: ['number']
        },
        columnGap: {
          toBe: 'number | "auto"',
          test: (value: any) => typeof value === 'number' || value === 'auto'
        },
        rowGap: {
          toBe: 'number | "auto"',
          test: (value: any) => typeof value === 'number' || value === 'auto'
        }
      })
      if (containerResult.status === 'error') {
        return containerResult
      }
    }
    if (params.valueScale) {
      const valueAxisResult = validateObject(params.valueScale, {
        // opposite: {
        //   toBeTypes: ['boolean']
        // },
        scaleDomain: {
          toBe: '[number | "min" | "auto", number | "max" | "auto"]',
          test: (value: any) => Array.isArray(value) && value.length === 2 && (typeof value[0] === 'number' || value[0] === 'min' || value[0] === 'auto') && (typeof value[1] === 'number' || value[1] === 'max' || value[1] === 'auto')
        },
        scaleRange: {
          toBe: '[number, number]',
          test: (value: any) => Array.isArray(value) && value.length === 2 && typeof value[0] === 'number' && typeof value[1] === 'number'
        }
      })
      if (valueAxisResult.status === 'error') {
        return valueAxisResult
      }
    }
    if (params.categoryScale) {
      const categoryAxisResult = validateObject(params.categoryScale, {
        reverse: {
          toBeTypes: ['boolean']
        },
        scaleDomain: {
          toBe: '[number, number | "max"]',
          test: (value: any) => Array.isArray(value) && value.length === 2 && typeof value[0] === 'number' && (typeof value[1] === 'number' || value[1] === 'max')
        },
        scalePadding: {
          toBeTypes: ['number']
        }
      })
      if (categoryAxisResult.status === 'error') {
        return categoryAxisResult
      }
    }
    
    return result
  },
})