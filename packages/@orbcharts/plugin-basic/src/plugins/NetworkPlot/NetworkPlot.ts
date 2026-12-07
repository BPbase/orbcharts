import { MOTION_VALIDATOR_RULES } from '../../../../../shared/motion'
import * as d3 from 'd3'
import { PADDING_VALIDATOR_RULES } from '../../utils/requiredPadding'
import {
  shareReplay,
  map,
  filter,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  Subject,
  switchMap,
  Observable,
  BehaviorSubject
} from 'rxjs'

import type { NetworkPlotExtendContext, NetworkPlotPluginParams, NetworkPlotAllLayerParams } from './types'
import { definePlotPlugin } from '@orbcharts/core'
import { validateObject } from '@orbcharts/core'
import { DEFAULT_NETWORK_PLOT_PLUGIN_PARAMS } from './defaults'
import {
  categoryDataMapObservable,
  containerSizeObservable,
  layoutObservable,
  fontSizePxObservable,
  highlightObservable,
  seriesDataMapObservable
} from '../../utils/observables'
import {
  multivariateComputedDataObservable,
  categoryLabelsObservable,
  NodeMapObservable,
  EdgeMapObservable,
  graphVisibleComputedDataObservable
} from './contextObservables'
import { ForceDirected } from './layers/ForceDirected'
import { ForceDirectedBubble } from './layers/ForceDirectedBubble'
import { Chord } from './layers/Chord'
import { ArcDiagram } from './layers/ArcDiagram'
import { GroupHull } from './layers/GroupHull'
import { createAutoPadding } from '../../utils/autoPadding'
import type { ForceSceneState } from './types'
export const NetworkPlot = definePlotPlugin<
  NetworkPlotExtendContext,
  NetworkPlotPluginParams,
  NetworkPlotAllLayerParams
>({
  name: 'NetworkPlot',
  defaultParams: DEFAULT_NETWORK_PLOT_PLUGIN_PARAMS,
  // 同時支援 svg 與 canvas 的資料圖形 Layer 依 graphicRenderer 選擇繪製方式
  layerRenderer: params => params.graphicRenderer,
  dataLayers: ['ForceDirected', 'ForceDirectedBubble', 'Chord', 'ArcDiagram', 'GroupHull'],
  layers: [ForceDirected, ForceDirectedBubble, Chord, ArcDiagram, GroupHull],
  setup: (props) => {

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

    const computedData$ = multivariateComputedDataObservable({
      selectedGraphData$: selectedGraphData$,
      pluginParams$: props.pluginParams$
    }).pipe(
      shareReplay(1)
    )

    const fontSizePx$ = fontSizePxObservable(props.context.theme$).pipe(
      shareReplay(1)
    )

    const graphHighlightNodes$ = highlightObservable({
      datumList$: computedData$.pipe(map(data => data.nodes)),
      styles$: props.pluginParams$.pipe(map(pluginParams => pluginParams.styles)),
      event$: props.context.event$
    }).pipe(
      shareReplay(1)
    )

    const graphHighlightEdges$ = highlightObservable({
      datumList$: computedData$.pipe(map(data => data.edges)),
      styles$: props.pluginParams$.pipe(map(pluginParams => pluginParams.styles)),
      event$: props.context.event$
    }).pipe(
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

    const forceSceneSubject$ = new BehaviorSubject<ForceSceneState>({
      nodes: [],
      transform: { x: 0, y: 0, k: 1 }
    })
    const groupClusterStrengthSubject$ = new BehaviorSubject<number>(0)

    const extendsContext: NetworkPlotExtendContext = {
      layout$,
      computedData$,
      fontSizePx$,
      graphHighlightNodes$,
      graphHighlightEdges$,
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
      // layoutSubscription.unsubscribe()
    }
  },
  validator: (params: NetworkPlotPluginParams) => {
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
    
    return result
  },
})