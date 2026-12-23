import { legendLayers, reportLegendGroups } from '../../../../../shared/legendSymbols'
import { VISIBLE_SERIES_RULE } from '../../../../../shared/visibleSeries'
import { MOTION_VALIDATOR_RULES } from '../../../../../shared/motion'
import type { ComputedDatumGrid } from '../../types/ComputedData'
import { createFramePlayback } from '../../utils/framePlayback'
import {
  tap,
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
import { definePlotPlugin, validateObject } from '@orbcharts/core'
import { DEFAULT_RACING_PLOT_PLUGIN_PARAMS } from './defaults'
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
  maxFrameIndexObservable,
  currentFrameLabelObservable,
  xScaleObservable,
  racingRankedSeriesDataObservable,
  computedRankedAmountObservable,
  rankedItemHeightObservable,
  rankedScaleListObservable
} from './contextObservables'
import { RacingBar } from './layers/RacingBar'
import { RacingLine, RacingAxes } from './layers/RacingLine'
import { RacingBubble } from './layers/RacingBubble'
import { SeriesLabel } from './layers/SeriesLabel'
import { FrameLabel } from './layers/FrameLabel'
import { ValueAxis } from './layers/ValueAxis'
import { ValueLabel } from './layers/ValueLabel'
import { createAutoPadding } from '../../utils/autoPadding'

const legend = /* @__PURE__ */ legendLayers({ RacingBar: 'rect', RacingBubble: 'circle', RacingLine: 'racingLine' })

export const RacingPlot = definePlotPlugin<
  RacingPlotExtendContext,
  RacingPlotPluginParams,
  RacingPlotAllLayerParams
>({
  name: 'RacingPlot',
  defaultParams: DEFAULT_RACING_PLOT_PLUGIN_PARAMS,
  // 同時支援 svg 與 canvas 的資料圖形 Layer（RacingBar）依 graphicRenderer 選擇繪製方式
  layerRenderer: params => params.graphicRenderer,
  dataLayers: legend.dataLayers,
  layers: [ValueAxis, RacingBar, ValueLabel, SeriesLabel, FrameLabel, RacingBubble, RacingLine, RacingAxes],
  setup: (props) => {
    legend.publish(props.updateShared)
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
      waitForInitialLegend: true,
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

    const panel = layout$.pipe(debounceTime(0)).subscribe(({ left, top, width, height }) =>
      props.updateShared({ plotArea: { x: left, y: top, width, height } }))
    const computedData$ = gridComputedDataObservable({
      selectedGridData$,
      pluginParams$: props.pluginParams$
    }).pipe(
      tap(data => reportLegendGroups(props.updateShared, data)),
      shareReplay({ bufferSize: 1, refCount: true })
    )

    const fontSizePx$ = fontSizePxObservable(props.context.theme$).pipe(shareReplay(1))

    const gridContainerPosition$ = gridContainerPositionObservable({
      selectedGridData$
    }).pipe(shareReplay(1))

    const afterAxes = autoPadding.afterInitialAxes(layout$, {
      ValueAxis: ['ValueAxis'], RacingAxes: ['RacingAxes'], RacingLine: ['RacingLine'], SeriesLabel: ['SeriesLabel']
    }, props.layerGroups)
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
    const player = createFramePlayback(() => currentFrameIndex$.value, i => currentFrameIndex$.next(i))
    let previousData: ComputedDatumGrid[][] | undefined
    combineLatest({
      data: computedData$, params: props.pluginParams$, ready: rankedScaleList$.pipe(take(1))
    }).pipe(takeUntil(destroy$)).subscribe(({ data, params }) => {
      const reset = previousData !== data
      previousData = data
      if (reset) currentFrameIndex$.next(0)
      player.configure((data[0]?.length ?? 0) - 1, params.frameInterval, params.loop, params.autoplay, reset)
    })

    // ---- extend context ----
    const gridHighlightState$ = plotHighlightState(props, combineLatest([computedData$, currentFrameIndex$]).pipe(
      map(([groups, frame]) => groups.flatMap(row => row.slice(0, frame + 1).filter(d => d.visible && d.value != null)))
    ))
    // Only the line has historical marks. Bars, labels and bubbles use this frame's IDs.
    const gridHighlight$ = combineLatest([computedData$, currentFrameIndex$, gridHighlightState$]).pipe(
      map(([groups, frame, state]) => groups.flatMap(row => {
        const datum = row[frame]
        return datum && state.ids.has(datum.id) ? [datum] : []
      })),
      shareReplay({ bufferSize: 1, refCount: true })
    )

    const extendsContext: RacingPlotExtendContext = {
      playing$: player.playing$,
      frameProgress: player.progress,
      togglePlayback: player.toggle,
      axisOwner: autoPadding.owner,
      graphicLayout$: layout$.pipe(afterAxes),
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
      panel.unsubscribe()
      autoPadding.destroy()
      player.destroy()
      destroy$.next()
      destroy$.complete()
    }
  },
  validator: (params) => {
    const result = validateObject(params, {
      styles: { toBeTypes: ['object'] },
      visibleSeries: VISIBLE_SERIES_RULE,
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
    if (result.status === 'success' && params.styles) return validateObject(params.styles, MOTION_VALIDATOR_RULES)
    return result
  }
})
