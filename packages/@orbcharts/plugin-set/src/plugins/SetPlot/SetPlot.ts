import { legendLayers, reportLegendGroups } from '../../../../../shared/legendSymbols'
import { VISIBLE_SERIES_RULE } from '../../../../../shared/visibleSeries'
import { plotHighlightStyles } from '../../../../../shared/highlight'
import { MOTION_VALIDATOR_RULES } from '../../../../../shared/motion'
import {
  tap,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  map,
  shareReplay
} from 'rxjs'
import { definePlotPlugin, validateObject } from '@orbcharts/core'
import type {
  SetPlotAllLayerParams,
  SetPlotExtendContext,
  SetPlotPluginParams
} from './types'
import { DEFAULT_SET_PLOT_PLUGIN_PARAMS } from './defaults'
import {
  PADDING_VALIDATOR_RULES,
  fontSizePxObservable,
  setHighlightObservable,
  setLayoutObservable
} from '../../utils/setUtils'
import {
  setComputedDataObservable,
  setVisibleComputedDataObservable
} from './contextObservables'
import { Venn } from './layers/Venn'

const legend = /* @__PURE__ */ legendLayers({ Venn: 'circle' })

export const SetPlot = definePlotPlugin<
  SetPlotExtendContext,
  SetPlotPluginParams,
  SetPlotAllLayerParams
>({
  name: 'SetPlot',
  defaultParams: DEFAULT_SET_PLOT_PLUGIN_PARAMS,
  layerRenderer: params => params.graphicRenderer,
  dataLayers: legend.dataLayers,
  layers: [Venn],
  setup: (props) => {
    legend.publish(props.updateShared)
    const selectedSeriesData$ = combineLatest({
      seriesData: props.context.seriesData$,
      datasetIndex: props.pluginParams$.pipe(
        map(p => p.datasetIndex),
        distinctUntilChanged()
      )
    }).pipe(
      debounceTime(0),
      map(({ seriesData, datasetIndex }) => seriesData[datasetIndex]),
      distinctUntilChanged(),
      shareReplay(1)
    )

    const layout$ = setLayoutObservable({
      size$: props.context.size$,
      padding$: props.pluginParams$.pipe(map(p => p.styles.padding)),
      plugins$: props.context.plugins$
    })

    const computedData$ = setComputedDataObservable({
      selectedSeriesData$,
      pluginParams$: props.pluginParams$
    }).pipe(
      tap(data => reportLegendGroups(props.updateShared, data)),
      shareReplay({ bufferSize: 1, refCount: true })
    )

    const visibleComputedData$ = setVisibleComputedDataObservable(computedData$).pipe(shareReplay(1))

    const fontSizePx$ = fontSizePxObservable(props.context.theme$)
    const styles$ = combineLatest([props.pluginParams$, props.context.plugins$]).pipe(
      map(pair => plotHighlightStyles(pair)),
      distinctUntilChanged()
    )

    const seriesHighlight$ = setHighlightObservable({
      datumList$: visibleComputedData$,
      styles$,
      event$: props.context.event$
    })

    props.highlightMatches$ = seriesHighlight$.pipe(map(rows => rows.length > 0))

    const extendContext: SetPlotExtendContext = {
      layout$,
      computedData$,
      visibleComputedData$,
      fontSizePx$,
      seriesHighlight$
    }

    props.context = {
      ...props.context,
      ...extendContext
    }

    return () => {}
  },
  validator: (params) => {
    const result = validateObject(params, {
      styles: { toBeTypes: ['object'] },
      visibleSeries: VISIBLE_SERIES_RULE,
      visibleFilter: { toBeTypes: ['Function'] },
      datasetIndex: { toBeTypes: ['number'] },
      graphicRenderer: {
        toBe: '"svg" | "canvas"',
        test: (v: any) => v === 'svg' || v === 'canvas'
      }
    })
    if (result.status === 'error') return result

    if (params.styles) {
      const stylesResult = validateObject(params.styles, {
        padding: { toBeTypes: ['object'] },
        highlightTarget: { toBeTypes: ['string'] },
        highlightDefault: { toBeTypes: ['string', 'null'] },
        unhighlightedOpacity: { toBe: '0–1', test: v => Number.isFinite(v) && v >= 0 && v <= 1 },
        ...MOTION_VALIDATOR_RULES,
        transitionEase: { toBeTypes: ['string'] }
      })
      if (stylesResult.status === 'error') return stylesResult

      if (params.styles.padding) {
        const paddingResult = validateObject(params.styles.padding, PADDING_VALIDATOR_RULES)
        if (paddingResult.status === 'error') return paddingResult
      }
    }

    return result
  }
})
