import {
  shareReplay,
  map,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  BehaviorSubject,
  Subject,
  take,
  takeUntil
} from 'rxjs'
import type { RacingPlotExtendContext, RacingPlotPluginParams, RacingPlotAllLayerParams } from './types'
import { defineSVGPlugin, validateObject } from '@orbcharts/core'
import { DEFAULT_RACING_PLOT_PLUGIN_PARAMS } from './defaults'
import { DEFAULT_CONTAINER } from '../../const/sharedPluginParams'
import {
  categoryDataMapObservable,
  containerSizeObservable,
  layoutObservable,
  fontSizePxObservable,
  highlightObservable,
  seriesDataMapObservable
} from '../../utils/observables'
import {
  gridComputedDataObservable,
  gridSeriesLabelsObservable,
  gridVisibleComputedDataObservable,
  gridContainerPositionObservable,
  maxFrameIndexObservable,
  currentFrameLabelObservable,
  xScaleObservable,
  racingRankedSeriesDataObservable,
  computedRankedAmountObservable,
  rankedItemHeightObservable,
  rankedScaleListObservable
} from './contextObservables'
import { RacingBar } from './layers/RacingBar'
import { RacingBubble } from './layers/RacingBubble'
import { SeriesLabel } from './layers/SeriesLabel'
import { CounterText } from './layers/CounterText'
import { ValueAxis } from './layers/ValueAxis'
import { ValueLabel } from './layers/ValueLabel'
import { createAutoPadding } from '../../utils/autoPadding'

export const RacingPlot = defineSVGPlugin<
  RacingPlotExtendContext,
  RacingPlotPluginParams,
  RacingPlotAllLayerParams
>({
  name: 'RacingPlot',
  defaultParams: DEFAULT_RACING_PLOT_PLUGIN_PARAMS,
  // 同時支援 svg 與 canvas 的資料圖形 Layer（RacingBar）依 graphicRenderer 選擇繪製方式
  layerRenderer: params => params.graphicRenderer,
  layers: [ValueAxis, RacingBar, ValueLabel, SeriesLabel, CounterText, RacingBubble],
  setup: (props) => {
    const destroy$ = new Subject<void>()

    // ---- currentFrameIndex (driven by autoplay or external) ----
    const currentFrameIndex$ = new BehaviorSubject<number>(0)

    // ---- select grid dataset ----
    const selectedGridData$ = combineLatest({
      gridData: props.context.gridData$,
      datasetIndex: props.pluginParams$.pipe(map(p => p.datasetIndex), distinctUntilChanged())
    }).pipe(
      debounceTime(0),
      map(({ gridData, datasetIndex }) => gridData[datasetIndex] ?? []),
      distinctUntilChanged(),
      shareReplay(1)
    )

    // ---- layout & sizes ----
    // -- 自動留白 --
    // 避開 Legend 等佔用的邊；軸 layer 透過 updateAxisRequiredPadding 回報需要的留白
    const autoPadding = createAutoPadding({
      pluginName: 'RacingPlot',
      size$: props.context.size$,
      padding$: props.pluginParams$.pipe(map(pluginParams => pluginParams.styles.padding)),
      plugins$: props.context.plugins$,
      updateShared: props.updateShared
    })

    const layout$ = layoutObservable({
      size$: props.context.size$,
      padding$: autoPadding.padding$
    }).pipe(shareReplay(1))

    const computedData$ = gridComputedDataObservable({
      selectedGridData$,
      pluginParams$: props.pluginParams$
    }).pipe(shareReplay(1))

    const fontSizePx$ = fontSizePxObservable(props.context.theme$).pipe(shareReplay(1))

    const gridContainerPosition$ = gridContainerPositionObservable({
      selectedGridData$
    }).pipe(shareReplay(1))

    const afterAxes = autoPadding.afterInitialAxes(layout$, {
      ValueAxis: ['ValueAxis'], SeriesLabel: ['SeriesLabel']
    })
    // The axis measures the provisional container. Compute rank positions from
    // the settled layout so the first rank never sees a cached provisional size.
    const getContainerSize = (source: typeof layout$) => containerSizeObservable({
      layout$: source,
      containerPosition$: gridContainerPosition$,
      container$: props.pluginParams$.pipe(map(() => DEFAULT_CONTAINER))
    }).pipe(shareReplay(1))
    const containerSize$ = getContainerSize(layout$)
    const rankingContainerSize$ = getContainerSize(layout$.pipe(afterAxes))

    const datumList$ = computedData$.pipe(map(d => d.flat()), shareReplay(1))

    const gridHighlight$ = highlightObservable({
      datumList$,
      styles$: props.pluginParams$.pipe(map(p => p.styles)),
      event$: props.context.event$
    }).pipe(shareReplay(1))

    const seriesLabels$ = gridSeriesLabelsObservable({ computedData$ })

    const SeriesDataMap$ = seriesDataMapObservable({ datumList$ }).pipe(shareReplay(1))

    const CategoryDataMap$ = categoryDataMapObservable({ datumList$ }).pipe(shareReplay(1))

    const visibleComputedData$ = gridVisibleComputedDataObservable({ computedData$ }).pipe(shareReplay(1))

    // ---- racing-specific ----

    const maxFrameIndex$ = maxFrameIndexObservable({ computedData$ }).pipe(shareReplay(1))

    const currentFrameLabel$ = currentFrameLabelObservable({
      computedData$,
      currentFrameIndex$
    }).pipe(shareReplay(1))

    const racingRankedSeriesData$ = racingRankedSeriesDataObservable({
      visibleComputedData$,
      currentFrameIndex$
    }).pipe(shareReplay(1))

    const xScale$ = xScaleObservable({
      racingRankedSeriesData$,
      currentFrameIndex$,
      containerSize$
    }).pipe(shareReplay(1))

    const computedRankedAmount$ = computedRankedAmountObservable({
      containerSize$: rankingContainerSize$,
      visibleComputedData$,
      fontSizePx$,
      limit$: props.pluginParams$.pipe(map(p => p.rankedScale.limit))
    }).pipe(shareReplay(1))

    const rankedItemHeight$ = rankedItemHeightObservable({
      containerSize$: rankingContainerSize$,
      fontSizePx$,
      computedRankedAmount$
    }).pipe(shareReplay(1))

    const rankedScaleList$ = rankedScaleListObservable({
      racingRankedSeriesData$,
      rankedItemHeight$
    }).pipe(shareReplay(1))

    // ---- autoplay ----
    let autoplayTimer: ReturnType<typeof setTimeout> | null = null

    const stopAutoplay = () => {
      if (autoplayTimer != null) {
        clearTimeout(autoplayTimer)
        autoplayTimer = null
      }
    }

    // When data changes (new dataset selected), reset frame index to 0
    computedData$.pipe(takeUntil(destroy$)).subscribe(() => {
      stopAutoplay()
      currentFrameIndex$.next(0)
    })

    combineLatest({
      pluginParams: props.pluginParams$,
      initialRanking: rankedScaleList$.pipe(take(1)),
      maxFrameIndex: maxFrameIndex$
    }).pipe(
      takeUntil(destroy$)
    ).subscribe(({ pluginParams, maxFrameIndex }) => {
      stopAutoplay()

      if (!pluginParams.autoplay) return

      const advance = () => {
        autoplayTimer = setTimeout(() => {
          const current = currentFrameIndex$.getValue()
          if (current < maxFrameIndex) {
            currentFrameIndex$.next(current + 1)
            advance()
          } else if (pluginParams.loop) {
            currentFrameIndex$.next(0)
            advance()
          }
        }, pluginParams.frameInterval)
      }

      advance()
    })

    // ---- extend context ----
    const extendsContext: RacingPlotExtendContext = {
      updateAxisRequiredPadding: autoPadding.updateRequiredPadding,
      layout$,
      computedData$,
      fontSizePx$,
      containerSize$,
      gridHighlight$,
      gridContainerPosition$,
      seriesLabels$,
      SeriesDataMap$,
      CategoryDataMap$,
      visibleComputedData$: visibleComputedData$.pipe(afterAxes),
      currentFrameIndex$,
      maxFrameIndex$,
      currentFrameLabel$: currentFrameLabel$.pipe(afterAxes),
      xScale$,
      racingRankedSeriesData$,
      computedRankedAmount$,
      rankedItemHeight$,
      rankedScaleList$
    }

    props.context = {
      ...props.context,
      ...extendsContext
    }

    return () => {
      autoPadding.destroy()
      stopAutoplay()
      destroy$.next()
      destroy$.complete()
    }
  },
  validator: (params: RacingPlotPluginParams) => {
    const result = validateObject(params, {
      styles: { toBeTypes: ['object'] },
      visibleFilter: { toBeTypes: ['Function'] },
      // valueAxis: { toBeTypes: ['object'] },
      autoplay: { toBeTypes: ['boolean'] },
      loop: { toBeTypes: ['boolean'] },
      frameInterval: { toBeTypes: ['number'] },
      graphicRenderer: {
        toBe: '"svg" | "canvas"',
        test: (value: any) => value === 'svg' || value === 'canvas'
      }
    })
    return result
  }
})
