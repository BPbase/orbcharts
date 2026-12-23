import { legendLayers, reportLegendGroups } from '../../../../../shared/legendSymbols'
import { MOTION_VALIDATOR_RULES } from '../../../../../shared/motion'
import {
  tap,
  shareReplay,
  map,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  switchMap,
  BehaviorSubject
} from 'rxjs'

import type { RangePlotExtendContext, RangePlotPluginParams, RangePlotAllLayerParams } from './types'
import type { CategoryAxisTickLabelLayout } from '../../baseLayers/BaseCategoryAxis'
import { definePlotPlugin, validateObject } from '@orbcharts/core'
import { DEFAULT_RANGE_PLOT_PLUGIN_PARAMS } from './defaults'
import { createPanelLabel } from '../../baseLayers/BasePanelLabel'
import { createCartesianPanels } from '../../utils/panel/cartesian'
import { SERIES_MODES, separateByRule } from '../../utils/panel/grouping'
import { rangePanels } from '../../baseLayers/rangePanels'
import {
  fontSizePxObservable,
  plotHighlightState,
  seriesDataMapObservable
} from '../../utils/observables'
import {
  multivariateComputedDataObservable,
  seriesLabelsObservable,
  seriesVisibleComputedDataObservable,
  categoryScaleDomainValueObservable,
  ordinalScaleObservable,
  gridAxesSizeObservable,
  gridAxesTransformObservable,
  gridAxesReverseTransformObservable,
  filteredMinMaxValueObservable,
  valueScaleObservable,
  categoryLabelsObservable
} from './contextObservables'
import { Candlestick } from './layers/Candlestick'
import { RangeArea } from './layers/RangeArea'
import { RangeBar } from './layers/RangeBar'
import { CategoryGuide } from './layers/CategoryGuide'
import { CategoryAxis } from './layers/CategoryAxis'
import { CategoryZoom } from './layers/CategoryZoom'
import { ValueAxis } from './layers/ValueAxis'
import { createCategoryLink, resolveCategoryLinkGroup } from '../../utils/categoryLink'
import { categoryListObservable } from '../../utils/categoryList'
import { getDimensionNames } from '../../utils/dimensions'

const PanelLabel = createPanelLabel<RangePlotExtendContext, RangePlotPluginParams>(context => context.panelHeadings$)

const legend = /* @__PURE__ */ legendLayers({ RangeBar: 'rect', Candlestick: 'rect', RangeArea: 'area' })

export const RangePlot = definePlotPlugin<
  RangePlotExtendContext,
  RangePlotPluginParams,
  RangePlotAllLayerParams
>({
  name: 'RangePlot',
  defaultParams: DEFAULT_RANGE_PLOT_PLUGIN_PARAMS,
  // 同時支援 svg 與 canvas 的資料圖形 Layer 依 graphicRenderer 選擇繪製方式
  layerRenderer: params => params.graphicRenderer,
  dataLayers: legend.dataLayers,
  layers: [PanelLabel, CategoryAxis, CategoryGuide, CategoryZoom, RangeBar, ValueAxis, Candlestick, RangeArea],
  setup: (props) => {
    legend.publish(props.updateShared)

    // ---- chart position ----
    const position$ = props.pluginParams$.pipe(
      map(p => p.valueAxisPosition),
      shareReplay(1)
    )

    // ---- zoom ----
    // 縮放範圍：由 categoryLink 同步（同組任一 Plugin 的縮放手勢），見 utils/categoryLink.ts
    const zoomedScaleDomain$ = new BehaviorSubject<[number, number | 'max'] | undefined>(undefined)
    // 共用類別軸的群組參數（留白對齊、縮放、輔助線）
    const categoryLinkParam$ = props.pluginParams$.pipe(
      map(params => params.categoryLink),
      distinctUntilChanged(),
      shareReplay(1)
    )

    const zoomedCategoryAxis$ = combineLatest({
      params: props.pluginParams$
    }).pipe(
      switchMap(({ params }) => zoomedScaleDomain$.pipe(
        map(scaleDomain => ({
          position: 'bottom' as const,   // category axis is always at the bottom
          scaleDomain: scaleDomain ? scaleDomain : params.categoryScale.scaleDomain,
          scalePadding: params.categoryScale.scalePadding
        }))
      )),
      shareReplay(1)
    )

    // ---- select series dataset ----
    const selectedSeriesData$ = combineLatest({
      seriesData: props.context.multivariateData$,
      datasetIndex: props.pluginParams$.pipe(map(p => p.datasetIndex), distinctUntilChanged())
    }).pipe(
      debounceTime(0),
      map(({ seriesData, datasetIndex }) => seriesData[datasetIndex] ?? []),
      distinctUntilChanged(),
      shareReplay(1)
    )

    // ---- layout & sizes ----
    // 避開 Legend 等佔用的邊；軸 layer 透過 updateAxisRequiredPadding 回報需要的留白
    const fontSizePx$ = fontSizePxObservable(props.context.theme$).pipe(shareReplay(1))
    const { autoPadding, layout$, panels$, measurementPositions$, containerSize$, isSeriesSeprate$ } = createCartesianPanels({
      pluginName: 'RangePlot',
      series$: selectedSeriesData$,
      pluginParams$: props.pluginParams$,
      fontSizePx$,
      categoryLink$: categoryLinkParam$.pipe(map(resolveCategoryLinkGroup)),
      size$: props.context.size$,
      padding$: props.pluginParams$.pipe(map(p => p.styles.padding)),
      plugins$: props.context.plugins$,
      updateShared: props.updateShared
    })
    const panelSubscription = panels$.subscribe(({ slots }) => {
      const fullSize = slots.length === 1 && slots[0].scale.every(n => n === 1)
      props.updateShared({ gridAxisPositions: fullSize ? undefined : slots })
    })

    // 共用類別軸：公開繪圖區與縮放狀態，同組的 Plugin 同步縮放與輔助線
    const categoryLink = createCategoryLink({
      pluginName: 'RangePlot',
      categoryLink$: categoryLinkParam$,
      layout$,
      plugins$: props.context.plugins$,
      event$: props.context.event$,
      eventTrigger$: props.context.eventTrigger$,
      updateShared: props.updateShared
    })
    const categoryLinkZoomSubscription = categoryLink.zoomScaleDomain$.subscribe(scaleDomain => {
      zoomedScaleDomain$.next(scaleDomain ?? undefined)
    })

    const computedData$ = multivariateComputedDataObservable({
      selectedSeriesData$,
      pluginParams$: props.pluginParams$
    }).pipe(
      tap(data => reportLegendGroups(props.updateShared, data)),
      shareReplay({ bufferSize: 1, refCount: true })
    )

    const gridAxesSize$ = gridAxesSizeObservable({ layout$ }).pipe(shareReplay(1))

    const datumList$ = computedData$.pipe(map(d => d.flat()), shareReplay(1))

    const SeriesDataMap$ = seriesDataMapObservable({ datumList$ }).pipe(shareReplay(1))

    const seriesLabels$ = seriesLabelsObservable({ computedData$ })

    // 依 categoryIndex 整理所有 series 的類別（series 模型不補空資料，第一個 series 不一定含有所有類別）
    const categoryList$ = categoryListObservable(computedData$).pipe(shareReplay(1))

    const categoryLabels$ = categoryLabelsObservable({ categoryList$ }).pipe(shareReplay(1))

    const visibleComputedData$ = seriesVisibleComputedDataObservable({ computedData$ }).pipe(shareReplay(1))

    const categoryScaleDomainValue$ = categoryScaleDomainValueObservable({
      computedData$,
      categoryAxis$: zoomedCategoryAxis$
    }).pipe(shareReplay(1))

    const ordinalScale$ = ordinalScaleObservable({
      computedData$,
      categoryScaleDomainValue$,
      layout$,
      position$
    }).pipe(shareReplay(1))

    const gridAxesTransform$ = gridAxesTransformObservable({
      layout$,
      position$
    }).pipe(shareReplay(1))

    const gridAxesReverseTransform$ = gridAxesReverseTransformObservable({ gridAxesTransform$ }).pipe(shareReplay(1))

    const valueAxis$ = props.pluginParams$.pipe(
      map(p => p.valueScale),
      shareReplay(1)
    )

    // 數值軸使用的維度：彙整顯示中的資料圖形 layer 回報的維度，都沒有回報時使用所有維度
    const layerValueDimensions = new Map<string, number[]>()
    const valueDimensions$ = new BehaviorSubject<number[]>([])
    const updateValueDimensions = (key: string, dimensionIndexes: number[] | null) => {
      if (dimensionIndexes) {
        layerValueDimensions.set(key, dimensionIndexes.filter(index => index >= 0))
      } else {
        layerValueDimensions.delete(key)
      }
      const merged = Array.from(new Set(Array.from(layerValueDimensions.values()).flat())).sort((a, b) => a - b)
      if (merged.join() !== valueDimensions$.value.join()) {
        valueDimensions$.next(merged)
      }
    }

    const dimensionNames$ = computedData$.pipe(
      map(data => getDimensionNames(data)),
      distinctUntilChanged((a, b) => a.join('\u0000') === b.join('\u0000')),
      shareReplay(1)
    )

    const filteredMinMaxValue$ = filteredMinMaxValueObservable({
      computedData$,
      categoryScaleDomainValue$,
      valueDimensions$: valueDimensions$.asObservable()
    }).pipe(shareReplay(1))

    const valueScale$ = valueScaleObservable({
      filteredMinMaxValue$,
      valueAxis$,
      layout$
    }).pipe(shareReplay(1))

    // CategoryAxis 回報刻度文字的排版，CategoryGuide（labelRotate: 'auto'）據以對齊軸上的刻度文字
    const categoryAxisTickLabelLayout$ = new BehaviorSubject<CategoryAxisTickLabelLayout | null>(null)

    const afterAxes = autoPadding.afterInitialAxes(layout$, { CategoryAxis: ['CategoryAxis'], ValueAxis: ['ValueAxis'] }, props.layerGroups)
    const gridContainerPosition$ = measurementPositions$.pipe(afterAxes, shareReplay({ bufferSize: 1, refCount: true }))
    const rangePanels$ = combineLatest([visibleComputedData$, panels$, ordinalScale$, valueScale$]).pipe(
      debounceTime(0),
      map(([rows, panels, x, y]) => rangePanels(rows, panels.slots, panels.size, x, y)),
      afterAxes,
      shareReplay({ bufferSize: 1, refCount: true })
    )
    const gridHighlightState$ = plotHighlightState(props, combineLatest([visibleComputedData$, categoryScaleDomainValue$]).pipe(
      map(([groups, [lo, hi]]) => groups.flat().filter(d => d.categoryIndex >= lo && d.categoryIndex <= hi))
    ))
    const gridHighlight$ = gridHighlightState$.pipe(map(state => state.rows))

    const extendsContext: RangePlotExtendContext = {
      categoryLink,
      axisOwner: autoPadding.owner,
      updateAxisRequiredPadding: autoPadding.updateRequiredPadding,
      updateValueDimensions,
      dimensionNames$,
      categoryAxisTickLabelLayout$: categoryAxisTickLabelLayout$.asObservable(),
      updateCategoryAxisTickLabelLayout: layout => categoryAxisTickLabelLayout$.next(layout),
      layout$,
      computedData$,
      fontSizePx$,
      containerSize$,
      gridHighlightState$,
      gridHighlight$,
      gridContainerPosition$,
      rangePanels$,
      measurementPositions$,
      isSeriesSeprate$,
      panelHeadings$: panels$.pipe(map(p => p.headings)),
      seriesLabels$,
      categoryLabels$,
      categoryList$,
      SeriesDataMap$,
      visibleComputedData$: visibleComputedData$.pipe(afterAxes),
      ordinalScale$,
      categoryScaleDomainValue$,
      zoomedCategoryAxis$,
      gridAxesSize$,
      gridAxesContainerSize$: containerSize$,
      gridAxesTransform$,
      gridAxesReverseTransform$,
      filteredMinMaxValue$,
      valueScale$
    }

    props.context = {
      ...props.context,
      ...extendsContext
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
      separateBy: separateByRule(SERIES_MODES),
      container: { toBeTypes: ['object'] },
      categoryLink: { toBeTypes: ['string'] },
      styles: { toBeTypes: ['object'] },
      visibleFilter: { toBeTypes: ['Function'] },
      categoryScale: { toBeTypes: ['object'] },
      valueScale: { toBeTypes: ['object'] },
      datasetIndex: { toBeTypes: ['number'] },
      graphicRenderer: {
        toBe: '"svg" | "canvas"',
        test: (value: any) => value === 'svg' || value === 'canvas'
      }
    })
    if (result.status === 'success' && params.container) {
      const gap = { toBe: 'number | "auto"', test: (value: unknown) => typeof value === 'number' || value === 'auto' }
      const container = validateObject(params.container, {
        columns: { toBeTypes: ['number'] }, rows: { toBeTypes: ['number'] }, columnGap: gap, rowGap: gap
      })
      if (container.status === 'error') return container
    }
    if (result.status === 'success' && params.styles) return validateObject(params.styles, MOTION_VALIDATOR_RULES)
    return result
  }
})

