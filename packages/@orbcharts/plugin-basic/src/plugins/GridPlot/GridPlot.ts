import { MOTION_VALIDATOR_RULES } from '../../../../../shared/motion'
import {
  shareReplay,
  of,
  map,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  Subject,
  switchMap,
  BehaviorSubject} from 'rxjs'

import { PADDING_VALIDATOR_RULES } from '../../utils/requiredPadding'
import type { GridPlotExtendContext, GridPlotPluginParams, GridPlotAllLayerParams } from './types'
import type { CategoryAxisTickLabelLayout } from '../../baseLayers/BaseCategoryAxis'
import { definePlotPlugin } from '@orbcharts/core'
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
import { createAutoPadding } from '../../utils/autoPadding'
import { createCategoryLink, resolveCategoryLinkGroup } from '../../utils/categoryLink'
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
  signedComputedDataObservable,
  stackLayoutObservable,
  filteredStackedMinMaxValueObservable,
  stackedAxesDataObservable,
  stackedGraphicTransformObservable,
  categoryScaleDomainValueObservable,
  filteredMinMaxValueObservable,
  gridAxesTransformObservable,
  gridAxesReverseTransformObservable,
  gridGraphicTransformObservable,
  gridGraphicReverseScaleObservable,
  getCategoryAxisPositionFromDirection,
  getValueAxisPositionFromDirection,
} from './contextObservables'
import { timeDomain } from '../../utils/continuousTime'
import { accumulateSeries, waterfallSteps } from './specialLayout'
import { WaterfallBar, Lollipop, Dumbbell, Marimekko } from './layers/specialBars'
import type { GridPlotLineParams } from './types'
import { Bar } from './layers/Bar'
import { TriangleBar } from './layers/TriangleBar'
import { CategoryGuide } from './layers/CategoryGuide'
import { CategoryAxis } from './layers/CategoryAxis'
import { ReferenceLine, ReferenceArea } from './layers/references'
import { ValueLabel, EndLabel } from './layers/labels'
import type { GridPlotBarParams } from './types'
import { CategoryZoom } from './layers/CategoryZoom'
import { CategoryBubble } from './layers/CategoryBubble'
import { Point } from './layers/Point'
import { Area } from './layers/Area'
import { Line } from './layers/Line'
import { StackedBar } from './layers/StackedBar'
import { StackedValueAxis } from './layers/StackedValueAxis'
import { ValueAxis } from './layers/ValueAxis'
import { DivergingBar } from './layers/DivergingBar'
import { StackedArea } from './layers/StackedArea'

let scaleOwnerId = 0
const timeLayers = new Set(['Line', 'Area', 'Point', 'CategoryAxis', 'CategoryGuide', 'CategoryZoom', 'ValueAxis'])

// layers 傳入「建構子」，由 createPlugin 在每個 plugin 實例建立時各自實例化
//（不可在 module 層級共用 layer 單例，否則同頁多個 plugin 實例會互搶 layer）
export const GridPlot = definePlotPlugin<
  GridPlotExtendContext,
  GridPlotPluginParams,
  GridPlotAllLayerParams
>({
  name: 'GridPlot',
  defaultParams: DEFAULT_SERIES_PLOT_PARAMS,
  // 同時支援 svg 與 canvas 的資料圖形 Layer（如 Bar）依 graphicRenderer 選擇繪製方式
  layerRenderer: params => params.graphicRenderer,
  dataLayers: ['Bar', 'TriangleBar', 'Point', 'CategoryBubble', 'Area', 'Line', 'StackedBar', 'DivergingBar', 'StackedArea', 'WaterfallBar', 'Lollipop', 'Dumbbell', 'Marimekko'],
  layers: [Bar, TriangleBar, CategoryGuide, CategoryAxis, CategoryZoom, Point, CategoryBubble, Area, Line, StackedBar, StackedValueAxis, ValueAxis, DivergingBar, StackedArea, ReferenceLine, ReferenceArea, ValueLabel, EndLabel, WaterfallBar, Lollipop, Dumbbell, Marimekko],
  setup: (props) => {
    
    // 縮放範圍：由 categoryLink 同步（同組任一 Plugin 的縮放手勢），見 utils/categoryLink.ts
    const zoomedScaleDomain$ = new BehaviorSubject<[number, number | "max"] | undefined>(undefined)
    // 共用類別軸的群組參數（留白對齊、縮放、輔助線）
    const categoryLinkParam$ = props.pluginParams$.pipe(
      map(params => params.categoryLink),
      distinctUntilChanged(),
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
      map(({ gridData, datasetIndex }) => gridData[datasetIndex] ?? []),
      distinctUntilChanged(),
      shareReplay(1)
    )

    const owner = ++scaleOwnerId
    props.updateShared({ gridScaleOwner: owner })
    const mode$ = combineLatest([props.pluginParams$, props.context.encoding$, props.context.plugins$]).pipe(
      map(([params, encoding, plugins]) => {
        if (params.categoryScale.scaleType !== 'time') return ''
        if (encoding.category.type !== 'time') return "需要 encoding.category.type = 'time'"
        const info = plugins.find(p => p.shared?.gridScaleOwner === owner)
        const incompatible = info?.shownLayers.filter(name => !timeLayers.has(name)) ?? []
        return incompatible.length ? incompatible.join(', ') : 'time'
      }),
      distinctUntilChanged(),
      map(reason => {
        if (reason && reason !== 'time') console.warn('GridPlot 連續時間軸改用等距排列：' + reason)
        return reason === 'time' ? 'time' as const : 'band' as const
      }),
      distinctUntilChanged(), shareReplay({ bufferSize: 1, refCount: true })
    )
    const initialCategoryAxis$ = combineLatest([props.pluginParams$, selectedGridData$, mode$]).pipe(
      map(([p, rows, scaleType]) => scaleType === 'time'
        ? { ...p.categoryScale, scaleType, scaleDomain: timeDomain(rows[0] ?? [], p.categoryScale), scalePadding: 0 }
        : { ...p.categoryScale, scaleType }),
      shareReplay({ bufferSize: 1, refCount: true })
    )
    const zoomedCategoryAxis$ = initialCategoryAxis$.pipe(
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

    // -- 自動留白 --
    // 軸 layer 透過 updateAxisRequiredPadding 回報需要的留白；同名 GridPlot 對齊、避開 Legend 等佔用的邊
    const panelGap = 8
    const splitPanels$ = combineLatest([selectedGridData$, props.pluginParams$]).pipe(
      map(([series, params]) => params.separateSeries && series.length > 1),
      distinctUntilChanged()
    )
    const autoPadding = createAutoPadding({
      pluginName: 'GridPlot',
      waitForInitialLegend: true,
      occupiedGap$: splitPanels$.pipe(map(split => split ? panelGap : 0)),
      categoryLink$: categoryLinkParam$.pipe(map(resolveCategoryLinkGroup)),
      size$: props.context.size$,
      padding$: props.pluginParams$.pipe(
        map(pluginParams => pluginParams.styles.padding)
      ),
      plugins$: props.context.plugins$,
      updateShared: props.updateShared
    })
    const updateAxisRequiredPadding = autoPadding.updateRequiredPadding

    // CategoryAxis 回報刻度文字的排版，CategoryGuide（labelRotate: 'auto'）據以對齊軸上的刻度文字
    const categoryAxisTickLabelLayout$ = new BehaviorSubject<CategoryAxisTickLabelLayout | null>(null)
    const updateCategoryAxisTickLabelLayout = (layout: CategoryAxisTickLabelLayout | null) => {
      categoryAxisTickLabelLayout$.next(layout)
    }
    const padding$ = autoPadding.padding$

    const outerLayout$ = layoutObservable({ size$: props.context.size$, padding$ })
    // An inner gutter can change without changing the outside margins. Give
    // that trial a new identity so each axis reports on the same panel sizes.
    const panelPadding$ = combineLatest([splitPanels$, autoPadding.ownRequiredPadding$]).pipe(
      map(([split, axes]) => split ? axes : undefined),
      distinctUntilChanged()
    )
    const layout$ = combineLatest([outerLayout$, panelPadding$]).pipe(
      map(([layout, panelPadding]) => ({ ...layout, panelPadding })),
      shareReplay(1)
    )

    // 共用類別軸：公開繪圖區與縮放狀態，同組的 Plugin 同步縮放與輔助線
    const categoryLink = createCategoryLink({
      pluginName: 'GridPlot',
      categoryLink$: categoryLinkParam$,
      unit$: mode$,
      layout$,
      plugins$: props.context.plugins$,
      event$: props.context.event$,
      eventTrigger$: props.context.eventTrigger$,
      updateShared: props.updateShared
    })
    const categoryLinkZoomSubscription = categoryLink.zoomScaleDomain$.subscribe(scaleDomain => {
      zoomedScaleDomain$.next(scaleDomain ?? undefined)
    })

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

    const rawComputedData$ = gridComputedDataObservable({
      selectedGridData$: selectedGridData$,
      pluginParams$: props.pluginParams$
    }).pipe(
      shareReplay(1)
    )

    const computedData$ = combineLatest([rawComputedData$, mode$]).pipe(
      map(([rows, mode]) => mode === 'time' ? rows.map(row => row.filter(d => d.categoryTime != null)
        .sort((a, b) => a.categoryTime! - b.categoryTime!)) : rows),
      shareReplay({ bufferSize: 1, refCount: true })
    )

    const fontSizePx$ = fontSizePxObservable(props.context.theme$).pipe(
      shareReplay(1)
    )

    const isSeriesSeprate$ = props.pluginParams$.pipe(
      map(d => d.separateSeries),
      distinctUntilChanged(),
      shareReplay(1)
    )
    
    // Only facing axes need room inside the grid. Legend and outer padding stay at the perimeter.
    const panelParams$ = combineLatest([props.pluginParams$, panelPadding$]).pipe(
      map(([params, axes]) => axes ? {
        ...params,
        container: {
          ...params.container,
          columnGap: params.container.columnGap === 'auto' ? axes.left + axes.right + panelGap : params.container.columnGap,
          rowGap: params.container.rowGap === 'auto' ? axes.top + axes.bottom + panelGap : params.container.rowGap,
        }
      } : params),
      shareReplay(1)
    )
    const gridContainerPosition$ = gridContainerPositionObservable({
      selectedGridData$: selectedGridData$,
      pluginParams$: panelParams$,
      layout$: layout$,
    }).pipe(
      shareReplay(1)
    )

    // The common case already has a shared plotArea. Publish additional
    // transforms only for panels that occupy a portion of the plot.
    const panelSubscription = combineLatest([gridContainerPosition$, isSeriesSeprate$])
      .subscribe(([positions, separate]) => {
        const panels = separate ? positions : positions.slice(0, 1)
        const fullSize = panels.length === 1 && panels[0].scale.every(n => n === 1)
        // updateShared compares with the last published value before notifying peers.
        props.updateShared({ gridAxisPositions: fullSize ? undefined : panels })
      })

    const containerSize$ = containerSizeObservable({
      layout$: layout$,
      containerPosition$: gridContainerPosition$,
      container$: panelParams$.pipe(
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

    const afterAxes = autoPadding.afterInitialAxes(layout$, {
      CategoryAxis: ['CategoryAxis'], ValueAxis: ['ValueAxis'], StackedValueAxis: ['StackedValueAxis']
    }, props.layerGroups)
    // 軸用候選版面試排；所有資料座標都從同一份已確認的版面開始。
    const graphicLayout$ = layout$.pipe(afterAxes, shareReplay({ bufferSize: 1, refCount: true }))

    const graphicAxesSize$ = gridAxesSizeObservable({
      direction$,
      layout$: graphicLayout$
    }).pipe(
      shareReplay({ bufferSize: 1, refCount: true })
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

    // mirrorSeries：指定的 series 往反方向繪製（只影響座標與數值範圍，資料的 value 不變）
    const mirrorSeries$ = props.pluginParams$.pipe(
      map(params => params.mirrorSeries ?? []),
      distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
      shareReplay(1)
    )
    const isMirrored$ = mirrorSeries$.pipe(
      map(mirrorSeries => mirrorSeries.length > 0),
      distinctUntilChanged(),
      shareReplay(1)
    )
    const signedComputedData$ = signedComputedDataObservable({
      computedData$,
      mirrorSeries$
    }).pipe(
      shareReplay(1)
    )

    const computedAxesData$ = gridComputedAxesDataObservable({
      computedData$: computedData$,
      signedComputedData$,
      categoryAxis$: initialCategoryAxis$,
      valueAxis$,
      direction$,
      layout$: graphicLayout$,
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

    const stackLayout$ = stackLayoutObservable({
      computedData$,
      isSeriesSeprate$,
      pluginParams$: props.pluginParams$
    }).pipe(
      shareReplay(1)
    )

    const computedStackedData$ = computedStackedDataObservables({
      computedData$: computedData$,
      isSeriesSeprate$: isSeriesSeprate$,
      stackLayout$
    }).pipe(
      shareReplay(1)
    )

    const categoryScaleDomainValue$ = categoryScaleDomainValueObservable({
      selectedGridData$: selectedGridData$,
      categoryAxis$: zoomedCategoryAxis$
    }).pipe(
      shareReplay(1)
    )

    const activeBarParams$ = new BehaviorSubject<GridPlotBarParams | null>(null)
    const lineMode$ = new BehaviorSubject<NonNullable<GridPlotLineParams['accumulate']>>('none')
    const waterfallCategories$ = new BehaviorSubject<string[] | null>(null)
    const lineValues$ = combineLatest([signedComputedData$, lineMode$]).pipe(
      map(([rows, mode]) => mode === 'none' ? rows : rows.map(row => accumulateSeries(row, mode))),
      shareReplay({ bufferSize: 1, refCount: true })
    )

    const rawLimits$ = filteredMinMaxValueObservable({
      computedData$: signedComputedData$,
      categoryScaleDomainValue$: categoryScaleDomainValue$,
      timeMode$: mode$.pipe(map(mode => mode === 'time')),
      symmetric$: isMirrored$,
      valueAxis$
    }).pipe(
      shareReplay(1)
    )

    // 累計從全系列起算，縮放時才依視窗內的起訖值決定數值軸。
    const filteredMinMaxValue$ = combineLatest({
      raw: rawLimits$, rows: signedComputedData$, line: lineValues$, mode: lineMode$,
      subtotals: waterfallCategories$, domain: categoryScaleDomainValue$, bar: activeBarParams$, scaleType: mode$
    }).pipe(map(({ raw, rows, line, mode, subtotals, domain, bar, scaleType }): [number, number] => {
      if (!subtotals && mode === 'none') return raw
      let [min, max] = bar ? raw : [0, 0]
      const visible = (index: number) => index >= domain[0] && index <= domain[1]
      if (subtotals) {
        const names = new Set(subtotals)
        for (const row of rows) waterfallSteps(row, names).forEach((step, i) => {
          if (!step || !visible(i)) return
          min = Math.min(min, step.start, step.end)
          max = Math.max(max, step.start, step.end)
        })
      }
      if (mode !== 'none') {
        for (const datum of line.flat()) {
          if (!datum.visible || datum.value == null || !visible(scaleType === 'time' ? datum.categoryTime! : datum.categoryIndex)) continue
          min = Math.min(min, datum.value)
          max = Math.max(max, datum.value)
        }
      }
      return [min, max]
    }), shareReplay({ bufferSize: 1, refCount: true }))

    const filteredStackedMinMaxValue$ = filteredStackedMinMaxValueObservable({
      computedData$,
      stackLayout$,
      categoryScaleDomainValue$,
      symmetric$: isMirrored$,
      valueAxis$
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
      originCategoryAxis$: initialCategoryAxis$,
      computedData$: signedComputedData$,
      categoryScaleDomainValue$: categoryScaleDomainValue$,
      filteredMinMaxValue$: filteredMinMaxValue$,
      categoryAxis$: zoomedCategoryAxis$,
      valueAxis$,
      direction$,
      layout$: graphicLayout$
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

    const stackedAxesData$ = stackedAxesDataObservable({
      computedData$,
      stackLayout$,
      direction$,
      layout$: graphicLayout$
    }).pipe(
      shareReplay(1)
    )

    const stackGroupAmount$ = stackLayout$.pipe(
      map(stackLayout => stackLayout.groupAmount),
      distinctUntilChanged(),
      shareReplay(1)
    )

    const stackedGraphicTransform$ = stackedGraphicTransformObservable({
      computedData$,
      stackLayout$,
      categoryScaleDomainValue$,
      filteredStackedMinMaxValue$,
      categoryAxis$: zoomedCategoryAxis$,
      valueAxis$,
      direction$,
      layout$: graphicLayout$
    }).pipe(
      shareReplay(1)
    )

    const stackedGraphicReverseScale$ = gridGraphicReverseScaleObservable({
      gridContainerPosition$,
      gridAxesTransform$,
      gridGraphicTransform$: stackedGraphicTransform$,
    }).pipe(
      shareReplay(1)
    )

    const lineAxesData$ = lineMode$.pipe(switchMap(mode => mode === 'none' ? visibleComputedAxesData$ :
      gridVisibleComputedAxesDataObservable({ computedAxesData$: gridComputedAxesDataObservable({
        computedData$: lineValues$, categoryAxis$: initialCategoryAxis$, valueAxis$, direction$, layout$: graphicLayout$
      }) })))
    const lineGraphicTransform$ = lineMode$.pipe(switchMap(mode => mode === 'none' ? gridGraphicTransform$ :
      gridGraphicTransformObservable({
        originCategoryAxis$: initialCategoryAxis$, computedData$: lineValues$, categoryScaleDomainValue$, filteredMinMaxValue$,
        categoryAxis$: zoomedCategoryAxis$, valueAxis$, direction$, layout$: graphicLayout$ })))
    const extendsContext: GridPlotExtendContext = {
      gridScaleOwner: owner,
      categoryLink,
      lineAxesData$, lineGraphicTransform$,
      lineCategoryDataMap$: lineMode$.pipe(switchMap(mode => mode === 'none' ? CategoryDataMap$ :
        categoryDataMapObservable({ datumList$: lineValues$.pipe(map(rows => rows.flat())) }))),
      setLineAccumulate: (mode = 'none') => {
        if (lineMode$.value !== mode) lineMode$.next(mode)
      },
      setWaterfallSubtotals: categories => waterfallCategories$.next(categories),
      activeBarParams$,
      setActiveBarParams: params => activeBarParams$.next(params),
      layout$: graphicLayout$,
      measurementLayout$: layout$,
      computedData$,
      fontSizePx$,
      isSeriesSeprate$,
      gridContainerPosition$,
      containerSize$,
      measurementAxesSize$: gridAxesSize$,
      gridAxesSize$: graphicAxesSize$,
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
      hitPluginParams$: combineLatest([props.pluginParams$, zoomedCategoryAxis$]).pipe(
        map(([params, categoryScale]) => ({ ...params, categoryScale }))),
      initialCategoryAxis$, zoomedCategoryAxis$,
      categoryAxisPosition$,
      updateAxisRequiredPadding,
      categoryAxisTickLabelLayout$: categoryAxisTickLabelLayout$.asObservable(),
      updateCategoryAxisTickLabelLayout,
      stackedAxesData$,
      stackGroupAmount$,
      stackedGraphicTransform$,
      stackedGraphicReverseScale$,
      // valueAxisPosition$
      // updateScaleDomain$
    }

    props.context = {
      ...props.context,
      ...extendsContext,
    }
    
    return () => {
      panelSubscription.unsubscribe()
      autoPadding.destroy()
      categoryLinkZoomSubscription.unsubscribe()
      categoryLink.destroy()
    }
  },
  validator: (params) => {
    const result = validateObject(params, {
      categoryLink: { toBeTypes: ['string'] },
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
      },
      graphicRenderer: {
        toBe: '"svg" | "canvas"',
        test: (value: any) => value === 'svg' || value === 'canvas'
      },
      stackNormalize: {
        toBeTypes: ['boolean']
      },
      stackOffset: {
        toBe: '"none" | "expand" | "wiggle" | "silhouette"',
        test: (value: any) => value === 'none' || value === 'expand' || value === 'wiggle' || value === 'silhouette'
      },
      stackGroups: {
        toBe: '"all" | string[][]',
        test: (value: any) => value === 'all'
          || (Array.isArray(value) && value.every((group: any) => Array.isArray(group) && group.every((label: any) => typeof label === 'string')))
      },
      stackCenterSeries: { toBeTypes: ['string', 'null'] },
      mirrorSeries: {
        toBeTypes: ['string[]']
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
        ...MOTION_VALIDATOR_RULES,
        transitionEase: {
          toBeTypes: ['string']
        }
      })
      if (stylesResult.status === 'error') {
        return stylesResult
      }
      if (params.styles.padding) {
        const paddingResult = validateObject(params.styles.padding, PADDING_VALIDATOR_RULES)
        if (paddingResult.status === 'error') {
          return paddingResult
        }
      }
    }
    if (params.container) {
      const containerResult = validateObject(params.container, {
        columns: {
          toBeTypes: ['number']
        },
        rows: {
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
        scaleType: { toBe: 'band | time', test: v => v === 'band' || v === 'time' },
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