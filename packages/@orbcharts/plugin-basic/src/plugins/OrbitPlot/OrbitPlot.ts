import { legendLayers, reportLegendKeys } from '../../../../../shared/legendSymbols'
import { VISIBLE_SERIES_RULE, sameVisibility, seriesFilter } from '../../../../../shared/visibleSeries'
import { MOTION_VALIDATOR_RULES } from '../../../../../shared/motion'
import { tap, combineLatest, debounceTime, distinctUntilChanged, map, shareReplay } from 'rxjs'
import { definePlotPlugin, validateObject } from '@orbcharts/core'
import { createAutoPadding } from '../../utils/autoPadding'
import { layoutObservable, plotHighlightState } from '../../utils/observables'
import { PADDING_VALIDATOR_RULES } from '../../utils/requiredPadding'
import type { ComputedDatumSeries } from '../../types/ComputedData'
import { DEFAULT_ORBIT_PLOT_PARAMS } from './defaults'
import { calcOrbitLayout } from './orbitLayout'
import { OrbitBubble } from './layers/OrbitBubble'
import { OrbitRing } from './layers/OrbitRing'
import type { OrbitPlotExtendContext, OrbitPlotPluginParams, OrbitPlotAllLayerParams } from './types'

const legend = /* @__PURE__ */ legendLayers({ OrbitBubble: 'circle' })

/**
 * 軌道泡泡圖（series 資料）：泡泡依 radiusBy 排在同心軌道上（forceRadial），以碰撞避免重疊
 * - radiusBy 'series'：每個 series 一個軌道（軌道泡泡圖）
 * - radiusBy 'value'：數值越大越靠近中心（中心輻射泡泡圖）
 */
export const OrbitPlot = definePlotPlugin<OrbitPlotExtendContext, OrbitPlotPluginParams, OrbitPlotAllLayerParams>({
  name: 'OrbitPlot',
  defaultParams: DEFAULT_ORBIT_PLOT_PARAMS,
  dataLayers: legend.dataLayers,
  layers: [OrbitRing, OrbitBubble],
  // OrbitBubble 依 graphicRenderer 選擇 svg 或 canvas；OrbitRing 只有 svg
  layerRenderer: params => params.graphicRenderer,
  validator: (params) => {
    const result = validateObject(params, {
      graphicRenderer: { toBe: '"svg" | "canvas"', test: (v: any) => v === 'svg' || v === 'canvas' },
      radiusBy: { toBe: '"series" | "value"', test: (v: any) => v === 'series' || v === 'value' },
      datasetIndex: { toBe: 'non-negative integer', test: (v: any) => Number.isInteger(v) && v >= 0 },
      styles: { toBeTypes: ['object'] },
      visibleSeries: VISIBLE_SERIES_RULE,
      visibleFilter: { toBeTypes: ['Function'] }
    })
    if (result.status === 'error' || !params.styles) return result
    const stylesResult = validateObject(params.styles, {
      padding: { toBeTypes: ['object'] },
      highlightTarget: { toBeTypes: ['string'] },
      highlightDefault: { toBeTypes: ['string', 'null'] },
      unhighlightedOpacity: { toBeTypes: ['number'] },
      ...MOTION_VALIDATOR_RULES,
      transitionEase: { toBeTypes: ['string'] }
    })
    if (stylesResult.status === 'error' || !params.styles.padding) return stylesResult
    return validateObject(params.styles.padding, PADDING_VALIDATOR_RULES)
  },
  setup: props => {
    legend.publish(props.updateShared)
    // -- 自動留白：避開 Legend 等佔用的邊 --
    const autoPadding = createAutoPadding({
      waitForInitialLegend: true,
      pluginName: 'OrbitPlot',
      size$: props.context.size$,
      padding$: props.pluginParams$.pipe(map(params => params.styles.padding)),
      plugins$: props.context.plugins$,
      updateShared: props.updateShared
    })
    const layout$ = layoutObservable({ size$: props.context.size$, padding$: autoPadding.padding$ }).pipe(
      shareReplay(1)
    )

    const selectedSeriesData$ = combineLatest({
      seriesData: props.context.seriesData$,
      datasetIndex: props.pluginParams$.pipe(map(params => params.datasetIndex), distinctUntilChanged())
    }).pipe(
      debounceTime(0),
      map(({ seriesData, datasetIndex }) => seriesData[datasetIndex] ?? []),
      distinctUntilChanged(),
      shareReplay(1)
    )

    // 只依賴系列選取與篩選，避免樣式參數更新時重新計算資料（重新啟動力導向模擬）
    const computedData$ = combineLatest({
      selectedSeriesData: selectedSeriesData$,
      visibleFilter: props.pluginParams$.pipe(distinctUntilChanged((a, b) => sameVisibility(a, b)), map(p => seriesFilter(p)))
    }).pipe(
      debounceTime(0),
      map(({ selectedSeriesData, visibleFilter }) => selectedSeriesData.flat().map((datum, seq) => ({
        ...datum,
        visible: visibleFilter ? visibleFilter(datum) !== false : true,
        seq
      }) as ComputedDatumSeries)),
      tap(data => reportLegendKeys(props.updateShared, data)),
      shareReplay({ bufferSize: 1, refCount: true })
    )

    const seriesLabels$ = selectedSeriesData$.pipe(
      map(data => Array.from(new Set(data.filter(series => series.length).map(series => series[0].series)))),
      distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
      shareReplay(1)
    )

    const seriesHighlight$ = plotHighlightState(props, computedData$.pipe(map(rows => rows.filter(d => d.visible)))).pipe(
      map(state => state.rows)
    )

    const orbitLayout$ = combineLatest({
      computedData: computedData$,
      seriesLabels: seriesLabels$,
      layout: layout$,
      radiusBy: props.pluginParams$.pipe(map(params => params.radiusBy), distinctUntilChanged())
    }).pipe(
      debounceTime(0),
      map(({ computedData, seriesLabels, layout, radiusBy }) => calcOrbitLayout({
        data: computedData,
        seriesLabels,
        radiusBy,
        left: layout.left,
        top: layout.top,
        width: layout.width,
        height: layout.height
      })),
      shareReplay(1)
    )

    const extendsContext: OrbitPlotExtendContext = {
      layout$,
      computedData$,
      seriesLabels$,
      seriesHighlight$,
      orbitLayout$
    }
    props.context = {
      ...props.context,
      ...extendsContext
    }

    return () => {
      autoPadding.destroy()
    }
  }
})
