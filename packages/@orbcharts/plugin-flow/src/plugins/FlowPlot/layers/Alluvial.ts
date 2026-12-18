import { map } from 'rxjs'
import { defineLayer } from '@orbcharts/core'
import type {
  FlowPlotAlluvialParams,
  FlowPlotExtendContext,
  FlowPlotPluginParams
} from '../types'
import { DEFAULT_FLOW_PLOT_ALLUVIAL_PARAMS } from '../defaults'
import { validateFlowLayerParams } from './Sankey'
import { createFlowSvg } from './flowRendererSvg'
import { createFlowCanvas } from './flowRendererCanvas'

const pluginName = 'FlowPlot'
const layerName = 'Alluvial'
const LAYER_INDEX_OF_GRAPHIC = 4

export const Alluvial = defineLayer<FlowPlotExtendContext, FlowPlotPluginParams, FlowPlotAlluvialParams>({
  name: layerName,
  reuseSetupOnParamsChange: true,
  defaultParams: DEFAULT_FLOW_PLOT_ALLUVIAL_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC,
  initShow: false,
  validator: validateFlowLayerParams,
  setup: {
    svg: ({ svgG, pluginParams$, layerParams$, context }) => {
      return createFlowSvg({
        svgG,
        pluginName,
        layerName,
        layout$: context.layout$,
        visibleComputedData$: context.visibleComputedData$,
        layerParams$,
        styles$: pluginParams$.pipe(map(p => p.styles)),
        theme$: context.theme$,
        fontSizePx$: context.fontSizePx$,
        graphHighlightNodes$: context.graphHighlightNodes$,
        graphHighlightEdges$: context.graphHighlightEdges$,
        eventTrigger$: context.eventTrigger$
      })
    },
    canvas: ({ canvas, pluginParams$, layerParams$, context }) => {
      return createFlowCanvas({
        canvas,
        pluginName,
        layerName,
        size$: context.size$,
        layout$: context.layout$,
        visibleComputedData$: context.visibleComputedData$,
        layerParams$,
        styles$: pluginParams$.pipe(map(p => p.styles)),
        theme$: context.theme$,
        fontSizePx$: context.fontSizePx$,
        graphHighlightNodes$: context.graphHighlightNodes$,
        graphHighlightEdges$: context.graphHighlightEdges$,
        eventTrigger$: context.eventTrigger$
      })
    }
  }
})
