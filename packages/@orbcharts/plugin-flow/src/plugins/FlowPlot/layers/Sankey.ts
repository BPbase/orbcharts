import { map } from 'rxjs'
import { defineLayer, validateObject } from '@orbcharts/core'
import type {
  FlowPlotExtendContext,
  FlowPlotPluginParams,
  FlowPlotSankeyParams
} from '../types'
import { DEFAULT_FLOW_PLOT_SANKEY_PARAMS } from '../defaults'
import { createFlowSvg } from './flowRendererSvg'
import { createFlowCanvas } from './flowRendererCanvas'

const pluginName = 'FlowPlot'
const layerName = 'Sankey'
const LAYER_INDEX_OF_GRAPHIC = 4

export function validateFlowLayerParams (params: Partial<FlowPlotSankeyParams>) {
  return validateObject(params, {
    nodeAlign: {
      toBe: '"justify" | "left" | "right" | "center"',
      test: (v: any) => v === 'justify' || v === 'left' || v === 'right' || v === 'center'
    },
    nodeSort: {
      toBe: '"none" | "value" | "series"',
      test: (v: any) => v === 'none' || v === 'value' || v === 'series'
    },
    nodeWidth: {
      toBe: 'number > 0',
      test: (v: any) => typeof v === 'number' && v > 0
    },
    nodePadding: {
      toBe: 'number >= 0',
      test: (v: any) => typeof v === 'number' && v >= 0
    },
    nodeBorderRadius: {
      toBe: 'number >= 0',
      test: (v: any) => typeof v === 'number' && v >= 0
    },
    nodeColorType: { toBeOption: 'ColorType' },
    linkColorMode: {
      toBe: '"source" | "target" | "gradient" | "data"',
      test: (v: any) => v === 'source' || v === 'target' || v === 'gradient' || v === 'data'
    },
    linkOpacity: {
      toBe: 'number (0 ~ 1)',
      test: (v: any) => typeof v === 'number' && v >= 0 && v <= 1
    },
    linkHighlightOpacity: {
      toBe: 'number (0 ~ 1)',
      test: (v: any) => typeof v === 'number' && v >= 0 && v <= 1
    },
    labelVisible: { toBeTypes: ['boolean'] },
    labelOffset: { toBeTypes: ['number'] },
    labelColorType: { toBeOption: 'ColorType' },
    labelPosition: {
      toBe: '"auto" | "inside" | "outside"',
      test: (v: any) => v === 'auto' || v === 'inside' || v === 'outside'
    },
    iterations: {
      toBe: 'number >= 0',
      test: (v: any) => typeof v === 'number' && v >= 0
    }
  })
}

export const Sankey = defineLayer<FlowPlotExtendContext, FlowPlotPluginParams, FlowPlotSankeyParams>({
  name: layerName,
  reuseSetupOnParamsChange: true,
  defaultParams: DEFAULT_FLOW_PLOT_SANKEY_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC,
  initShow: true,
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
