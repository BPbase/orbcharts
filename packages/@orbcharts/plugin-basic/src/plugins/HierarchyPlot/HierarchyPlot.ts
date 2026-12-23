import { legendLayers, reportLegendKeys } from '../../../../../shared/legendSymbols'
import { MOTION_VALIDATOR_RULES } from '../../../../../shared/motion'
import * as d3 from 'd3'
import { PADDING_VALIDATOR_RULES } from '../../utils/requiredPadding'
import {
  tap,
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

import type { HierarchyPlotExtendContext, HierarchyPlotPluginParams, HierarchyPlotAllLayerParams } from './types'
import { definePlotPlugin } from '@orbcharts/core'
import { validateObject } from '@orbcharts/core'
import { DEFAULT_HIERARCHY_PLOT_PLUGIN_PARAMS } from './defaults'
import {
  categoryDataMapObservable,
  containerSizeObservable,
  layoutObservable,
  fontSizePxObservable,
  plotHighlightState,
  seriesDataMapObservable
} from '../../utils/observables'
import {
  treeComputedDataObservable,
  nodeListObservable,
  categoryLabelsObservable,
  treeVisibleComputedDataObservable
} from './contextObservables'
import { Treemap } from './layers/Treemap'
import { Sunburst } from './layers/Sunburst'
import { Icicle } from './layers/Icicle'
import { Tree } from './layers/Tree'
import { CirclePack } from './layers/CirclePack'
import { ForceTree } from './layers/ForceTree'
import { createAutoPadding } from '../../utils/autoPadding'
const legend = /* @__PURE__ */ legendLayers({
  Treemap: 'rect', Sunburst: 'rect', Icicle: 'rect',
  Tree: 'circle', CirclePack: 'circle', ForceTree: 'circle'
})

export const HierarchyPlot = definePlotPlugin<
  HierarchyPlotExtendContext,
  HierarchyPlotPluginParams,
  HierarchyPlotAllLayerParams
>({
  name: 'HierarchyPlot',
  defaultParams: DEFAULT_HIERARCHY_PLOT_PLUGIN_PARAMS,
  // 同時支援 svg 與 canvas 的資料圖形 Layer 依 graphicRenderer 選擇繪製方式
  layerRenderer: params => params.graphicRenderer,
  dataLayers: legend.dataLayers,
  layers: [Treemap, Sunburst, Icicle, Tree, CirclePack, ForceTree],
  setup: (props) => {
    legend.publish(props.updateShared)

    const selectedTreeData$ = combineLatest({
      treeData: props.context.treeData$,
      datasetIndex: props.pluginParams$.pipe(
        map(pluginParams => pluginParams.datasetIndex),
        distinctUntilChanged()
      )
    }).pipe(
      debounceTime(0),
      map(({ treeData, datasetIndex }) => treeData[datasetIndex]),
      distinctUntilChanged(),
      shareReplay(1)
    )

    // -- 自動留白 --
    // 避開 Legend 等佔用的邊
    const autoPadding = createAutoPadding({
      waitForInitialLegend: true,
      pluginName: 'HierarchyPlot',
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

    const computedData$ = treeComputedDataObservable({
      selectedTreeData$: selectedTreeData$,
      pluginParams$: props.pluginParams$
    }).pipe(
      shareReplay(1)
    )

    const fontSizePx$ = fontSizePxObservable(props.context.theme$).pipe(
      shareReplay(1)
    )

    const nodeList$ = nodeListObservable({
      computedData$: computedData$
    }).pipe(
      tap(data => reportLegendKeys(props.updateShared, data)),
      shareReplay({ bufferSize: 1, refCount: true })
    )

    const treeHighlightState$ = plotHighlightState(props, nodeList$.pipe(
      map(nodes => nodes.filter(node => node.visible))
    ))
    const treeHighlight$ = treeHighlightState$.pipe(map(state => state.rows))

    const CategoryDataMap$ = categoryDataMapObservable({
      datumList$: nodeList$
    }).pipe(
      shareReplay(1)
    )
    
    const categoryLabels$ = categoryLabelsObservable(CategoryDataMap$).pipe(
      shareReplay(1)
    )

    const visibleComputedData$ = treeVisibleComputedDataObservable({
      computedData$: computedData$
    }).pipe(
      shareReplay(1)
    )

    const extendsContext: HierarchyPlotExtendContext = {
      layout$,
      computedData$,
      fontSizePx$,
      treeHighlightState$,
      treeHighlight$,
      categoryLabels$,
      CategoryDataMap$,
      visibleComputedData$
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