import { legendLayers, reportLegendGroups } from '../../../../../shared/legendSymbols'
import { VISIBLE_SERIES_RULE } from '../../../../../shared/visibleSeries'
import { MOTION_VALIDATOR_RULES } from '../../../../../shared/motion'
import {
  tap,
  shareReplay,
  map,
  of,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  Subject,
  switchMap,
  BehaviorSubject
} from 'rxjs'

import type { RankPlotExtendContext, RankPlotPluginParams, RankPlotAllLayerParams } from './types'
import { definePlotPlugin, validateObject } from '@orbcharts/core'
import { DEFAULT_RANK_PLOT_PLUGIN_PARAMS } from './defaults'
import { DEFAULT_CONTAINER } from '../../const/sharedPluginParams'
import {
  categoryDataMapObservable,
  containerSizeObservable,
  layoutObservable,
  fontSizePxObservable,
  plotHighlightState,
  seriesDataMapObservable
} from '../../utils/observables'
import {
  gridComputedDataObservable,
  gridSeriesLabelsObservable,
  gridVisibleComputedDataObservable,
  gridContainerPositionObservable,
  categoryScaleDomainValueObservable,
  ordinalScaleObservable,
  gridAxesSizeObservable,
  gridAxesTransformObservable,
  gridAxesReverseTransformObservable,
  rankedSeriesDataObservable,
  computedRankedAmountObservable,
  rankedItemHeightObservable,
  rankedScaleListObservable,
  categoryRankMapObservable
} from './contextObservables'
import { CategoryAxis } from './layers/CategoryAxis'
import { CategoryGuide } from './layers/CategoryGuide'
import { CategoryZoom } from './layers/CategoryZoom'
import { RankPoint } from './layers/RankPoint'
import { RankBubble } from './layers/RankBubble'
import { RankAxis } from './layers/RankAxis'
import { RankLine } from './layers/RankLine'
import { createAutoPadding } from '../../utils/autoPadding'
import { createCategoryLink, resolveCategoryLinkGroup } from '../../utils/categoryLink'

let rankPlotIdSeq = 0

const legend = /* @__PURE__ */ legendLayers({ RankBubble: 'circle', RankPoint: 'point', RankLine: 'line' })

export const RankPlot = definePlotPlugin<
  RankPlotExtendContext,
  RankPlotPluginParams,
  RankPlotAllLayerParams
>({
  name: 'RankPlot',
  defaultParams: DEFAULT_RANK_PLOT_PLUGIN_PARAMS,
  // 同時支援 svg 與 canvas 的資料圖形 Layer 依 graphicRenderer 選擇繪製方式
  layerRenderer: params => params.graphicRenderer,
  dataLayers: legend.dataLayers,
  layers: [CategoryAxis, CategoryGuide, CategoryZoom, RankBubble, RankPoint, RankAxis, RankLine],
  setup: (props) => {
    legend.publish(props.updateShared)
    const rankPlotId = `rankPlot-${++rankPlotIdSeq}`
    props.updateShared({ rankPlotId })

    const rankLineShown$ = props.context.plugins$.pipe(
      map(plugins => {
        const self = plugins.find(p => (p.shared as { rankPlotId?: string } | undefined)?.rankPlotId === rankPlotId)
        return !!self && self.shownLayers.includes('RankLine')
      }),
      distinctUntilChanged(),
      shareReplay(1)
    )

    const rankMode$ = combineLatest({
      rankBy: props.pluginParams$.pipe(
        map(p => p.rankedScale.rankBy),
        distinctUntilChanged()
      ),
      rankLineShown: rankLineShown$
    }).pipe(
      map(({ rankBy, rankLineShown }): 'total' | 'category' => {
        if (rankBy === 'total' || rankBy === 'category') return rankBy
        return rankLineShown ? 'category' : 'total'
      }),
      distinctUntilChanged(),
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

    const zoomedCategoryAxis$ = props.pluginParams$.pipe(
      map(params => params.categoryScale),
      switchMap(categoryAxis => zoomedScaleDomain$.pipe(
        map(scaleDomain => scaleDomain
          ? { ...categoryAxis, scaleDomain }
          : categoryAxis
        )
      )),
      shareReplay(1)
    )

    // ---- select grid dataset ----
    const selectedGridData$ = combineLatest({
      gridData: props.context.gridData$,
      datasetIndex: props.pluginParams$.pipe(map(p => p.datasetIndex), distinctUntilChanged())
    }).pipe(
      debounceTime(0),
      map(({ gridData, datasetIndex }) => gridData[datasetIndex]),
      distinctUntilChanged(),
      shareReplay(1)
    )

    // ---- layout & sizes ----
    // -- 自動留白 --
    // 避開 Legend 等佔用的邊；軸 layer 透過 updateAxisRequiredPadding 回報需要的留白
    const autoPadding = createAutoPadding({
      waitForInitialLegend: true,
      pluginName: 'RankPlot',
      categoryLink$: categoryLinkParam$.pipe(map(resolveCategoryLinkGroup)),
      size$: props.context.size$,
      padding$: props.pluginParams$.pipe(map(pluginParams => pluginParams.styles.padding)),
      plugins$: props.context.plugins$,
      updateShared: props.updateShared
    })

    const layout$ = layoutObservable({
      size$: props.context.size$,
      padding$: autoPadding.padding$
    }).pipe(shareReplay(1))

    // 共用類別軸：公開繪圖區與縮放狀態，同組的 Plugin 同步縮放與輔助線
    const categoryLink = createCategoryLink({
      pluginName: 'RankPlot',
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

    const computedData$ = gridComputedDataObservable({
      selectedGridData$,
      pluginParams$: props.pluginParams$
    }).pipe(
      tap(data => reportLegendGroups(props.updateShared, data)),
      shareReplay({ bufferSize: 1, refCount: true })
    )

    const fontSizePx$ = fontSizePxObservable(props.context.theme$).pipe(shareReplay(1))

    const gridContainerPosition$ = gridContainerPositionObservable({
      selectedGridData$,
      layout$
    }).pipe(shareReplay(1))

    const containerSize$ = containerSizeObservable({
      layout$,
      containerPosition$: gridContainerPosition$,
      container$: of(DEFAULT_CONTAINER)
    }).pipe(shareReplay(1))

    const gridAxesSize$ = gridAxesSizeObservable({ layout$ }).pipe(shareReplay(1))

    const datumList$ = computedData$.pipe(map(d => d.flat()), shareReplay(1))

    const seriesLabels$ = gridSeriesLabelsObservable({ computedData$ })

    const SeriesDataMap$ = seriesDataMapObservable({ datumList$ }).pipe(shareReplay(1))

    const CategoryDataMap$ = categoryDataMapObservable({ datumList$ }).pipe(shareReplay(1))

    const visibleComputedData$ = gridVisibleComputedDataObservable({ computedData$ }).pipe(shareReplay(1))

    const categoryScaleDomainValue$ = categoryScaleDomainValueObservable({
      selectedGridData$,
      categoryAxis$: zoomedCategoryAxis$
    }).pipe(shareReplay(1))

    const ordinalScale$ = ordinalScaleObservable({
      computedData$,
      categoryScaleDomainValue$,
      layout$
    }).pipe(shareReplay(1))

    // const gridAxesTransform$ = gridAxesTransformObservable({
    //   layout$,
    //   categoryAxisPosition$: props.pluginParams$.pipe(map(p => p.categoryScale.position))
    // }).pipe(shareReplay(1))

    // const gridAxesReverseTransform$ = gridAxesReverseTransformObservable({ gridAxesTransform$ }).pipe(shareReplay(1))

    const rankedSeriesData$ = rankedSeriesDataObservable({
      visibleComputedData$,
      categoryScaleDomainValue$
    }).pipe(shareReplay(1))

    const computedRankedAmount$ = computedRankedAmountObservable({
      containerSize$,
      visibleComputedData$,
      fontSizePx$,
      limit$: props.pluginParams$.pipe(map(p => p.rankedScale.limit))
    }).pipe(shareReplay(1))

    const rankedItemHeight$ = rankedItemHeightObservable({
      containerSize$,
      fontSizePx$,
      computedRankedAmount$
    }).pipe(shareReplay(1))

    const rankedScaleList$ = rankedScaleListObservable({
      rankedSeriesData$,
      rankedItemHeight$
    }).pipe(shareReplay(1))

    const categoryRankMap$ = categoryRankMapObservable({
      rankedSeriesData$
    }).pipe(shareReplay(1))

    const afterAxes = autoPadding.afterInitialAxes(layout$, { CategoryAxis: ['CategoryAxis'], RankAxis: ['RankAxis'] }, props.layerGroups)
    const gridHighlightState$ = plotHighlightState(props, rankedSeriesData$.pipe(map(groups => groups.flat().filter(d => d.value != null))))
    const gridHighlight$ = gridHighlightState$.pipe(map(state => state.rows))

    const extendsContext: RankPlotExtendContext = {
      categoryLink,
      axisOwner: autoPadding.owner,
      updateAxisRequiredPadding: autoPadding.updateRequiredPadding,
      layout$,
      computedData$,
      fontSizePx$,
      containerSize$,
      gridHighlightState$,
      gridHighlight$,
      gridContainerPosition$,
      seriesLabels$,
      SeriesDataMap$,
      CategoryDataMap$,
      visibleComputedData$,
      ordinalScale$,
      categoryScaleDomainValue$,
      zoomedCategoryAxis$,
      gridAxesSize$,
      // gridAxesTransform$,
      // gridAxesReverseTransform$,
      rankedSeriesData$,
      graphicRankedSeriesData$: rankedSeriesData$.pipe(afterAxes),
      computedRankedAmount$,
      rankedItemHeight$,
      rankedScaleList$,
      rankMode$,
      categoryRankMap$
    }

    props.context = {
      ...props.context,
      ...extendsContext
    }

    return () => {
      autoPadding.destroy()
      categoryLinkZoomSubscription.unsubscribe()
      categoryLink.destroy()
    }
  },
  validator: (params) => {
    const result = validateObject(params, {
      categoryLink: { toBeTypes: ['string'] },
      styles: { toBeTypes: ['object'] },
      visibleSeries: VISIBLE_SERIES_RULE,
      visibleFilter: { toBeTypes: ['Function'] },
      rankedScale: { toBeTypes: ['object'] },
      graphicRenderer: {
        toBe: '"svg" | "canvas"',
        test: (value: any) => value === 'svg' || value === 'canvas'
      }
    })
    if (result.status === 'error') {
      return result
    }
    if (params.rankedScale) {
      const rankedScaleResult = validateObject(params.rankedScale, {
        limit: {
          toBe: 'number | "auto"',
          test: (value: any) => value === 'auto' || (typeof value === 'number' && value > 0)
        },
        rankBy: {
          toBe: '"auto" | "total" | "category"',
          test: (value: any) => value === 'auto' || value === 'total' || value === 'category'
        }
      })
      if (rankedScaleResult.status === 'error') {
        return rankedScaleResult
      }
    }
    if (result.status === 'success' && params.styles) return validateObject(params.styles, MOTION_VALIDATOR_RULES)
    return result
  }
})
