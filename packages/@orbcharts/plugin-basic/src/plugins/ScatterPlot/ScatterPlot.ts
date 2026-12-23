import { legendLayers, reportLegendGroups } from '../../../../../shared/legendSymbols'
import { createPanelLabel } from '../../baseLayers/BasePanelLabel'
import { SCATTER_MODES, separateByRule } from '../../utils/panel/grouping'
import { MOTION_VALIDATOR_RULES } from '../../../../../shared/motion'
import { PADDING_VALIDATOR_RULES } from '../../utils/requiredPadding'
import {
  tap,
  shareReplay,
  map,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  switchMap,
  Observable,
  BehaviorSubject
} from 'rxjs'

import type { ScatterPlotExtendContext, ScatterPlotPluginParams, ScatterPlotAllLayerParams } from './types'
import { definePlotPlugin, type DefinePluginConfig } from '@orbcharts/core'
import { validateObject } from '@orbcharts/core'
import { DEFAULT_SCATTER_PLOT_PARAMS } from './defaults'
import {
  categoryDataMapObservable,
  fontSizePxObservable,
  plotHighlightState,
  seriesDataMapObservable
} from '../../utils/observables'
import {
  computedXYDataObservable,
  // multiValueAxesTransformObservable,
  // multiValueAxesReverseTransformObservable,
  graphicTransformObservable,
  graphicReverseScaleObservable,
  seriesLabelsObservable,
  visibleComputedDataObservable,
  visibleComputedSumDataObservable,
  visibleComputedRankingByIndexDataObservable,
  visibleComputedRankingBySumDataObservable,
  visibleComputedXYDataObservable,
  xyMinMaxObservable,
  valueLabelsObservable,
  filteredXYMinMaxDataObservable,
  // visibleComputedRankingDataObservable,
  // rankingAmountLimitObservable,
  // rankingScaleObservable
  xScaleObservable,
  // xSumScaleObservable,
  yScaleObservable,
  ordinalScaleDomainObservable,
  ordinalPaddingObservable,
  ordinalScaleObservable,
  multivariateComputedDataObservable,
  // valueLabelsObservable
} from './contextObservables'
import { Point } from './layers/Point'
import { Bubble } from './layers/Bubble'
import { XYGuide } from './layers/XYGuide'
import { XYAxes } from './layers/XYAxes'
import { QuadrantGuide } from './layers/QuadrantGuide'
import { PointLabel } from './layers/PointLabel'
import { TrendLine } from './layers/TrendLine'
import { FramePlayer } from './layers/FramePlayer'
import { DensityContour } from './layers/DensityContour'
import { ConnectedLine } from './layers/ConnectedLine'
import { isDimension } from './scatterSequence'
import { XZoom } from './layers/XZoom'
import { scatterGroups, scatterRows } from './scatterPanels'
import { createCartesianPanels } from '../../utils/panel/cartesian'

const PanelLabel = createPanelLabel<ScatterPlotExtendContext, ScatterPlotPluginParams>(context => context.panelHeadings$)

const legend = /* @__PURE__ */ legendLayers({
  Point: 'point', Bubble: 'circle', TrendLine: 'trend',
  DensityContour: 'contour', ConnectedLine: 'line'
})

/** ScatterPlot 的共用設定。外部圖層可複製此設定與 layers 陣列，沿用同一套座標與互動。 */
export const scatterPlotConfig: DefinePluginConfig<
  ScatterPlotExtendContext,
  ScatterPlotPluginParams,
  ScatterPlotAllLayerParams
> = {
  name: 'ScatterPlot',
  defaultParams: DEFAULT_SCATTER_PLOT_PARAMS,
  // 同時支援 svg 與 canvas 的資料圖形 Layer（Point、Bubble）依 graphicRenderer 選擇繪製方式
  layerRenderer: params => params.graphicRenderer,
  dataLayers: legend.dataLayers,
  layers: [PanelLabel, Point, Bubble, XYGuide, XYAxes, XZoom, QuadrantGuide, PointLabel, TrendLine, FramePlayer, DensityContour, ConnectedLine],
  setup: (props) => {
    legend.publish(props.updateShared)
    
    const zoomedScaleDomain$ = new BehaviorSubject<[number, number | "max"] | undefined>(undefined)
    // 只套用 ScatterPlot 的 XZoom 產生的縮放（類別軸 Plugin 的縮放是類別索引，不適用於 X 軸）
    const zoomSubscription = props.context.event$.subscribe(event => {
      if (event.eventName === 'zoom' && event.pluginName === 'ScatterPlot' && event.layerName === 'XZoom'
        && event.data && event.data.scaleDomain) {
        zoomedScaleDomain$.next(event.data.scaleDomain)
      }
    })

    const zoomedXAxis$ = props.pluginParams$.pipe(
      switchMap(({ xScale: xAxis }) => zoomedScaleDomain$.pipe(
        map(scaleDomain => {
          if (!scaleDomain) {
            return xAxis
          }
          return {
            ...xAxis,
            scaleDomain,
            // XZoom emits the displayed domain, which already includes the scale margins.
            scaleRange: [0, 1] as [number, number]
          }
        })
      )),
      shareReplay(1)
    )

    // const zoomedYAxis$ = props.pluginParams$.pipe(
    //   switchMap(({ yScale: yAxis }) => zoomedScaleDomain$.pipe(
    //     map(scaleDomain => {
    //       if (!scaleDomain) {
    //         return yAxis
    //       }
    //       return {
    //         ...yAxis,
    //         scaleDomain
    //       }
    //     })
    //   )),
    //   shareReplay(1)
    // )
    const yAxis$ = props.pluginParams$.pipe(
      map(params => params.yScale),
      shareReplay(1)
    )

    const selectedMultivariateData$ = combineLatest({
      multivariateData: props.context.multivariateData$,
      datasetIndex: props.pluginParams$.pipe(
        map(pluginParams => pluginParams.datasetIndex),
        distinctUntilChanged()
      )
    }).pipe(
      debounceTime(0),
      map(({ multivariateData, datasetIndex }) => multivariateData[datasetIndex] ?? []),
      distinctUntilChanged(),
      shareReplay(1)
    )

    const computedData$ = multivariateComputedDataObservable({
      selectedMultivariateData$: selectedMultivariateData$,
      pluginParams$: props.pluginParams$
    }).pipe(
      tap(data => reportLegendGroups(props.updateShared, data)),
      shareReplay({ bufferSize: 1, refCount: true })
    )

    const fontSizePx$ = fontSizePxObservable(props.context.theme$).pipe(
      shareReplay(1)
    )

    const mode$ = props.pluginParams$.pipe(map(params => params.separateBy), distinctUntilChanged())
    const grouping$ = combineLatest([selectedMultivariateData$, mode$]).pipe(
      map(([series, mode]) => ({ mode, groups: scatterGroups(series, mode) })),
      shareReplay(1)
    )
    const groups$ = grouping$.pipe(map(({ groups }) => groups))
    const panelKeys$ = groups$.pipe(
      map(groups => groups.map(group => group.key)),
      distinctUntilChanged((a, b) => a.length === b.length && a.every((key, i) => key === b[i]))
    )
    const { autoPadding, layout$, panels$, containerSize$, isSeriesSeprate$, isSeparated$ } = createCartesianPanels({
      pluginName: 'ScatterPlot',
      groups$,
      pluginParams$: props.pluginParams$,
      fontSizePx$,
      size$: props.context.size$,
      padding$: props.pluginParams$.pipe(map(params => params.styles.padding)),
      plugins$: props.context.plugins$,
      updateShared: props.updateShared
    })

    // In merged mode circles retain one drawing group per series.
    const measurementPositions$ = combineLatest([panels$, isSeparated$]).pipe(
      map(([panels, split]) => split ? panels.slots : panels.positions)
    )
    const panels = combineLatest([layout$, panels$, isSeparated$])
      .pipe(debounceTime(0)).subscribe(([layout, { slots }, separate]) => {
        props.updateShared({
          plotArea: { x: layout.left, y: layout.top, width: layout.width, height: layout.height },
          gridAxisPositions: separate ? slots : undefined
        })
      })

    const xyValueIndex$: Observable<[number, number]> = props.context.encoding$.pipe(
      // map(d => [d.xAxis.valueIndex, d.yAxis.valueIndex] as [number, number]),
      map(encoding => [0, 1] as [number, number]),
      distinctUntilChanged((a, b) => a[0] === b[0] && a[1] === b[1]),
      shareReplay(1)
    )

    const datumList$ = computedData$.pipe(
      map(d => d.flat())
    ).pipe(
      shareReplay(1)
    )

    const seriesLabels$ = seriesLabelsObservable({
      computedData$: computedData$,
    })

    const SeriesDataMap$ = seriesDataMapObservable({
      datumList$: datumList$
    }).pipe(
      shareReplay(1)
    )

    // const CategoryDataMap$ = categoryDataMapObservable({
    //   datumList$: datumList$
    // }).pipe(
    //   shareReplay(1)
    // )

    const valueLabels$ = valueLabelsObservable({
      encoding$: props.context.encoding$,
      // computedData$: computedData$,
    }).pipe(
      shareReplay(1)
    )

    const xyMinMax$ = xyMinMaxObservable({
      computedData$: computedData$,
      xyValueIndex$
    }).pipe(
      shareReplay(1)
    )

    const visibleComputedData$ = visibleComputedDataObservable({
      computedData$: computedData$,
    }).pipe(
      shareReplay(1)
    )

    const ordinalScaleDomain$ = ordinalScaleDomainObservable({
      xAxis$: zoomedXAxis$,
      visibleComputedData$: visibleComputedData$,
    }).pipe(
      shareReplay(1)
    )

    const visibleComputedSumData$ = visibleComputedSumDataObservable({
      visibleComputedData$,
      ordinalScaleDomain$
    }).pipe(
      shareReplay(1)
    )

    // const valueIndex$ = observer.fullDataFormatter$.pipe(
    //   map(d => d.yAxis.valueIndex),
    //   distinctUntilChanged()
    // )

    const visibleComputedRankingByIndexData$ = visibleComputedRankingByIndexDataObservable({
      isSeriesSeprate$,
      visibleComputedData$,
      xyValueIndex$
    }).pipe(
      shareReplay(1)
    )

    const visibleComputedRankingBySumData$ = visibleComputedRankingBySumDataObservable({
      isSeriesSeprate$,
      visibleComputedSumData$
    }).pipe(
      shareReplay(1)
    )

    const computedXYData$ = computedXYDataObservable({
      computedData$: computedData$,
      xyMinMax$,
      xyValueIndex$,
      layout$: layout$,
    }).pipe(
      shareReplay(1)
    )

    const visibleComputedXYData$ = visibleComputedXYDataObservable({
      computedXYData$: computedXYData$,
    }).pipe(
      shareReplay(1)
    )

    const filteredXYMinMaxData$ = filteredXYMinMaxDataObservable({
      visibleComputedXYData$: visibleComputedXYData$,
      xyMinMax$,
      xyValueIndex$,
      xAxis$: zoomedXAxis$,
      yAxis$
    }).pipe(
      shareReplay(1)
    )

    // const visibleComputedRankingData$ = visibleComputedRankingDataObservable({
    //   visibleComputedData$
    // }).pipe(
    //   shareReplay(1)
    // )

    // const rankingAmountLimit$ = rankingAmountLimitObservable({
    //   layout$: observer.layout$,
    //   textSizePx$
    // }).pipe(
    //   shareReplay(1)
    // )

    // const rankingScale$ = rankingScaleObservable({
    //   layout$: observer.layout$,
    //   visibleComputedRankingData$,
    //   rankingAmountLimit$
    // }).pipe(
    //   shareReplay(1)
    // )

    // const multiValueAxesTransform$ = multiValueAxesTransformObservable({
    //   fullDataFormatter$: observer.fullDataFormatter$,
    //   layout$: observer.layout$
    // }).pipe(
    //   shareReplay(1)
    // )

    // const multiValueAxesReverseTransform$ = multiValueAxesReverseTransformObservable({
    //   multiValueAxesTransform$
    // }).pipe(
    //   shareReplay(1)
    // )
    
    const afterAxes = autoPadding.afterInitialAxes(layout$, { XYAxes: ['XYAxes-x', 'XYAxes-y'] }, props.layerGroups)
    const containerPosition$ = measurementPositions$.pipe(afterAxes, shareReplay({ bufferSize: 1, refCount: true }))
    const graphicTransform$ = graphicTransformObservable({
      xyMinMax$,
      xyValueIndex$,
      filteredXYMinMaxData$,
      xAxis$: zoomedXAxis$,
      yAxis$,
      layout$: layout$.pipe(afterAxes)
    }).pipe(
      shareReplay(1)
    )

    const graphicReverseScale$ = graphicReverseScaleObservable({
      containerPosition$: containerPosition$,
      // multiValueAxesTransform$: multiValueAxesTransform$,
      graphicTransform$: graphicTransform$,
    }).pipe(
      shareReplay(1)
    )

    const xScale$ = xScaleObservable({
      visibleComputedSumData$,
      xAxis$: zoomedXAxis$,
      filteredXYMinMaxData$,
      containerSize$: containerSize$,
    }).pipe(
      shareReplay(1)
    )

    // const xSumScale$ = xSumScaleObservable({
    //   fullDataFormatter$: observer.fullDataFormatter$,
    //   filteredXYMinMaxData$,
    //   containerSize$: containerSize$,
    // }).pipe(
    //   shareReplay(1)
    // )

    const yScale$ = yScaleObservable({
      yAxis$,
      filteredXYMinMaxData$,
      containerSize$: containerSize$,
    }).pipe(
      shareReplay(1)
    )

    // const ordinalPadding$ = ordinalPaddingObservable({
    //   ordinalScaleDomain$,
    //   computedData$: computedData$,
    //   containerSize$: containerSize$,
    // }).pipe(
    //   shareReplay(1)
    // )

    // const ordinalScale$ = ordinalScaleObservable({
    //   ordinalScaleDomain$,
    //   computedData$: computedData$,
    //   containerSize$: containerSize$,
    //   ordinalPadding$
    // }).pipe(
    //   shareReplay(1)
    // )

    // 軸域與泡泡大小以跨影格資料計算，播放只更新圖上的資料點。
    const frame$ = new BehaviorSubject<{ index: number, value?: number } | null>(null)
    const framePoints$ = combineLatest([visibleComputedXYData$, frame$]).pipe(
      map(([groups, frame]) => frame == null ? groups : groups.map(series =>
        series.filter(d => frame.value != null && d.multivariate[frame.index]?.value === frame.value)
      )),
      shareReplay({ bufferSize: 1, refCount: true })
    )
    const circleRows$ = combineLatest([framePoints$, grouping$]).pipe(
      map(([rows, { groups, mode }]) => scatterRows(rows, groups, mode)),
      afterAxes,
      shareReplay({ bufferSize: 1, refCount: true })
    )
    const highlightState$ = plotHighlightState(props, framePoints$.pipe(map(groups => groups.flat())))
    const highlight$ = highlightState$.pipe(map(state => state.rows))

    const extendsContext: ScatterPlotExtendContext = {
      isSeparated$,
      panelKeys$,
      circleKeys$: mode$.pipe(switchMap(mode => mode === 'category' ? panelKeys$ : seriesLabels$)),
      circleRows$,
      setCountDomain: countDomain => props.updateShared({ countDomain }),
      axisOwner: autoPadding.owner,
      measurementPositions$,
      panelHeadings$: panels$.pipe(map(panels => panels.headings)),
      updateAxisRequiredPadding: autoPadding.updateRequiredPadding,
      layout$,
      computedData$,
      fontSizePx$,
      isSeriesSeprate$,
      containerPosition$,
      containerSize$,
      highlightState$,
      highlight$,
      seriesLabels$,
      SeriesDataMap$,
      valueLabels$,
      xyMinMax$,
      xyValueIndex$,
      filteredXYMinMaxData$,
      visibleComputedData$,
      visibleComputedRankingByIndexData$,
      visibleComputedXYData$: framePoints$.pipe(afterAxes),
      setFrame: frame => frame$.next(frame),
      graphicTransform$,
      graphicReverseScale$,
      xScale$,
      yScale$,
      zoomedXAxis$,
      yAxis$
    }

    props.context = {
      ...props.context,
      ...extendsContext,
    }
    
    return () => {
      autoPadding.destroy()
      zoomSubscription.unsubscribe()
      panels.unsubscribe()
      // layoutSubscription.unsubscribe()
    }
  },
  validator: (params) => {
    const result = validateObject(params, {
      styles: {
        toBeTypes: ['object'],
      },
      visibleFilter: {
        toBeTypes: ['Function']
      },
      container: {
        toBeTypes: ['object']
      },
      xScale: {
        toBeTypes: ['object']
      },
      yScale: {
        toBeTypes: ['object']
      },
      separateBy: separateByRule(SCATTER_MODES),
      datasetIndex: {
        toBeTypes: ['number']
      },
      loop: { toBeTypes: ['boolean'] },
      autoplay: { toBeTypes: ['boolean'] },
      frameDimension: { toBe: 'dimension name or index', test: isDimension },
      graphicRenderer: {
        toBe: '"svg" | "canvas"',
        test: (value: any) => value === 'svg' || value === 'canvas'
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
    if (params.yScale) {
    const valueAxisResult = validateObject(params.yScale, {
      scaleDomain: {
        toBe: '[number | "min" | "auto", number | "max" | "auto"]',
        test: (value) => Array.isArray(value) && value.length === 2 && (typeof value[0] === 'number' || value[0] === 'min' || value[0] === 'auto') && (typeof value[1] === 'number' || value[1] === 'max' || value[1] === 'auto')
      },
      scaleRange: {
        toBe: '[number, number]',
        test: (value) => Array.isArray(value) && value.length === 2 && typeof value[0] === 'number' && typeof value[1] === 'number'
      },
    })
    if (valueAxisResult.status === 'error') {
      return valueAxisResult
    }
    }
    if (params.xScale) {
      const groupAxisResult = validateObject(params.xScale, {
        scaleDomain: {
          toBe: '[number | "min" | "auto", number | "max" | "auto"]',
          test: (value) => Array.isArray(value) && value.length === 2 && (typeof value[0] === 'number' || value[0] === 'min' || value[0] === 'auto') && (typeof value[1] === 'number' || value[1] === 'max' || value[1] === 'auto')
        },
        scaleRange: {
          toBe: '[number, number]',
          test: (value) => Array.isArray(value) && value.length === 2 && typeof value[0] === 'number' && typeof value[1] === 'number'
        },
      })
      if (groupAxisResult.status === 'error') {
        return groupAxisResult
      }
    }
    
    return result
  },
}

export const ScatterPlot = definePlotPlugin(scatterPlotConfig)
