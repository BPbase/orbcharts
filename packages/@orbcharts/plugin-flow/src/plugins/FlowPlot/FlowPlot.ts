import { legendLayers, reportLegendKeys } from '../../../../../shared/legendSymbols'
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
  FlowPlotAllLayerParams,
  FlowPlotExtendContext,
  FlowPlotPluginParams
} from './types'
import { DEFAULT_FLOW_PLOT_PLUGIN_PARAMS } from './defaults'
import {
  PADDING_VALIDATOR_RULES,
  flowHighlightObservable,
  flowLayoutObservable,
  fontSizePxObservable
} from '../../utils/flowUtils'
import {
  flowComputedDataObservable,
  flowEdgeMapObservable,
  flowNodeMapObservable,
  flowVisibleComputedDataObservable
} from './contextObservables'
import { Sankey } from './layers/Sankey'
import { Alluvial } from './layers/Alluvial'

const legend = /* @__PURE__ */ legendLayers({ Sankey: 'rect', Alluvial: 'rect' })

export const FlowPlot = definePlotPlugin<
  FlowPlotExtendContext,
  FlowPlotPluginParams,
  FlowPlotAllLayerParams
>({
  name: 'FlowPlot',
  defaultParams: DEFAULT_FLOW_PLOT_PLUGIN_PARAMS,
  layerRenderer: params => params.graphicRenderer,
  dataLayers: legend.dataLayers,
  layers: [Sankey, Alluvial],
  setup: (props) => {
    legend.publish(props.updateShared)
    const selectedGraphData$ = combineLatest({
      graphData: props.context.graphData$,
      datasetIndex: props.pluginParams$.pipe(
        map(p => p.datasetIndex),
        distinctUntilChanged()
      )
    }).pipe(
      debounceTime(0),
      map(({ graphData, datasetIndex }) => graphData[datasetIndex]),
      distinctUntilChanged(),
      shareReplay(1)
    )

    const layout$ = flowLayoutObservable({
      size$: props.context.size$,
      padding$: props.pluginParams$.pipe(map(p => p.styles.padding)),
      plugins$: props.context.plugins$
    })

    const computedData$ = flowComputedDataObservable({
      selectedGraphData$,
      pluginParams$: props.pluginParams$
    }).pipe(
      tap(data => reportLegendKeys(props.updateShared, data.nodes)),
      shareReplay({ bufferSize: 1, refCount: true })
    )

    const NodeMap$ = flowNodeMapObservable(computedData$).pipe(shareReplay(1))
    const EdgeMap$ = flowEdgeMapObservable(computedData$).pipe(shareReplay(1))

    const visibleComputedData$ = flowVisibleComputedDataObservable({
      computedData$,
      NodeMap$
    }).pipe(shareReplay(1))

    const fontSizePx$ = fontSizePxObservable(props.context.theme$)
    const styles$ = combineLatest([props.pluginParams$, props.context.plugins$]).pipe(
      map(pair => plotHighlightStyles(pair)),
      distinctUntilChanged()
    )

    const graphHighlightNodes$ = flowHighlightObservable({
      datumList$: visibleComputedData$.pipe(map(d => d.nodes)),
      styles$,
      event$: props.context.event$
    })

    const graphHighlightEdges$ = flowHighlightObservable({
      datumList$: visibleComputedData$.pipe(map(d => d.edges)),
      styles$,
      event$: props.context.event$
    })

    props.highlightMatches$ = combineLatest([graphHighlightNodes$, graphHighlightEdges$]).pipe(
      map(([nodes, edges]) => nodes.length > 0 || edges.length > 0)
    )

    const extendContext: FlowPlotExtendContext = {
      layout$,
      computedData$,
      visibleComputedData$,
      fontSizePx$,
      graphHighlightNodes$,
      graphHighlightEdges$,
      NodeMap$,
      EdgeMap$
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
