import { legendLayers, reportLegendKeys } from '../../../../../shared/legendSymbols'
import { plotHighlightStyles } from '../../../../../shared/highlight'
import { MOTION_VALIDATOR_RULES } from '../../../../../shared/motion'
import { PADDING_VALIDATOR_RULES } from '../../utils/requiredPadding'
import {
  tap,
  shareReplay,
  map,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  BehaviorSubject
} from 'rxjs'

import type { NetworkPlotExtendContext, NetworkPlotPluginParams, NetworkPlotAllLayerParams } from './types'
import { definePlotPlugin } from '@orbcharts/core'
import { validateObject } from '@orbcharts/core'
import { DEFAULT_NETWORK_PLOT_PLUGIN_PARAMS } from './defaults'
import {
  categoryDataMapObservable,
  layoutObservable,
  fontSizePxObservable,
  highlightHoverObservable
} from '../../utils/observables'
import {
  multivariateComputedDataObservable,
  categoryLabelsObservable,
  NodeMapObservable,
  EdgeMapObservable,
  graphVisibleComputedDataObservable
} from './contextObservables'
import { indexNetwork, isGraphEdge, selectNetwork } from './networkHighlight'
import { ForceDirected } from './layers/ForceDirected'
import { ForceDirectedBubble } from './layers/ForceDirectedBubble'
import { Chord } from './layers/Chord'
import { ArcDiagram } from './layers/ArcDiagram'
import { GroupHull } from './layers/GroupHull'
import { createAutoPadding } from '../../utils/autoPadding'
import type { ForceSceneState } from './types'
const legend = /* @__PURE__ */ legendLayers({
  ForceDirected: 'node', ForceDirectedBubble: 'circle', Chord: 'rect',
  ArcDiagram: 'circle', GroupHull: 'hull'
})

export const NetworkPlot = definePlotPlugin<
  NetworkPlotExtendContext,
  NetworkPlotPluginParams,
  NetworkPlotAllLayerParams
>({
  name: 'NetworkPlot',
  defaultParams: DEFAULT_NETWORK_PLOT_PLUGIN_PARAMS,
  // 同時支援 svg 與 canvas 的資料圖形 Layer 依 graphicRenderer 選擇繪製方式
  layerRenderer: params => params.graphicRenderer,
  dataLayers: legend.dataLayers,
  layers: [ForceDirected, ForceDirectedBubble, Chord, ArcDiagram, GroupHull],
  setup: (props) => {
    legend.publish(props.updateShared)

    const selectedGraphData$ = combineLatest({
      graphData: props.context.graphData$,
      datasetIndex: props.pluginParams$.pipe(
        map(pluginParams => pluginParams.datasetIndex),
        distinctUntilChanged()
      )
    }).pipe(
      debounceTime(0),
      map(({ graphData, datasetIndex }) => graphData[datasetIndex]),
      distinctUntilChanged(),
      // A dataset may arrive later or disappear while this plot stays mounted.
      map(data => data ?? { nodes: [], edges: [] }),
      shareReplay(1)
    )

    // -- 自動留白 --
    // 避開 Legend 等佔用的邊
    const autoPadding = createAutoPadding({
      waitForInitialLegend: true,
      pluginName: 'NetworkPlot',
      size$: props.context.size$,
      padding$: props.pluginParams$.pipe(map(pluginParams => pluginParams.styles.padding)),
      plugins$: props.context.plugins$,
      updateShared: props.updateShared
    })

    const layout$ = layoutObservable({
      size$: props.context.size$,
      padding$: autoPadding.padding$
    }).pipe(
      shareReplay(1)
    )

    const computedData$ = multivariateComputedDataObservable({
      selectedGraphData$: selectedGraphData$,
      pluginParams$: props.pluginParams$
    }).pipe(
      tap(data => reportLegendKeys(props.updateShared, data.nodes)),
      shareReplay({ bufferSize: 1, refCount: true })
    )

    const fontSizePx$ = fontSizePxObservable(props.context.theme$).pipe(
      shareReplay(1)
    )

    const CategoryNodeMap$ = categoryDataMapObservable({
      datumList$: computedData$.pipe(map(data => data.nodes))
    }).pipe(
      shareReplay(1)
    )

    const CategoryEdgeMap$ = categoryDataMapObservable({
      datumList$: computedData$.pipe(map(data => data.edges))
    }).pipe(
      shareReplay(1)
    )

    const NodeMap$ = NodeMapObservable(computedData$).pipe(
      shareReplay(1)
    )

    const EdgeMap$ = EdgeMapObservable(computedData$).pipe(
      shareReplay(1)
    )

    const categoryLabels$ = categoryLabelsObservable(CategoryNodeMap$, CategoryEdgeMap$).pipe(
      shareReplay(1)
    )

    const visibleComputedData$ = graphVisibleComputedDataObservable({
      computedData$: computedData$,
      NodeMap$
    }).pipe(
      shareReplay(1)
    )

    const graphHighlight$ = combineLatest({
      index: visibleComputedData$.pipe(map(indexNetwork)),
      params: combineLatest([props.pluginParams$, props.context.plugins$]).pipe(
        map(([params, plugins]) => {
          const styles = plotHighlightStyles([params, plugins])
          return styles === params.styles ? params : { ...params, styles }
        }),
        distinctUntilChanged()
      ),
      hover: highlightHoverObservable(props.context.event$, isGraphEdge)
    }).pipe(
      debounceTime(0),
      map(({ index, params, hover }) => selectNetwork(index, params, hover)),
      shareReplay({ bufferSize: 1, refCount: true })
    )

    // Adjacent mode already dims unrelated networks at the mark level.
    props.highlightMatches$ = graphHighlight$.pipe(map(state => state.active))

    const forceSceneSubject$ = new BehaviorSubject<ForceSceneState>({
      nodes: [],
      transform: { x: 0, y: 0, k: 1 }
    })
    const groupClusterStrengthSubject$ = new BehaviorSubject<number>(0)

    const extendsContext: NetworkPlotExtendContext = {
      layout$,
      computedData$,
      fontSizePx$,
      graphHighlight$,
      graphHighlightNodes$: graphHighlight$.pipe(map(state => state.nodes)),
      graphHighlightEdges$: graphHighlight$.pipe(map(state => state.edges)),
      categoryLabels$,
      CategoryNodeMap$,
      CategoryEdgeMap$,
      NodeMap$,
      EdgeMap$,
      visibleComputedData$,
      forceScene$: forceSceneSubject$.asObservable(),
      publishForceScene: (scene: ForceSceneState) => forceSceneSubject$.next(scene),
      groupClusterStrength$: groupClusterStrengthSubject$.asObservable().pipe(distinctUntilChanged()),
      setGroupClusterStrength: (strength: number) => {
        if (groupClusterStrengthSubject$.value !== strength) {
          groupClusterStrengthSubject$.next(strength)
        }
      }
    }

    props.context = {
      ...props.context,
      ...extendsContext,
    }
    
    return () => {
      autoPadding.destroy()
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
      datasetIndex: {
        toBeTypes: ['number']
      },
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
          toBe: '"adjacent" | "datum" | "series" | "category" | "none"',
          test: value => ['adjacent', 'datum', 'series', 'category', 'none'].includes(value)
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
    
    return result
  },
})
