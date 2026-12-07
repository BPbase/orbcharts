import * as d3 from 'd3'
import {
  Subject,
  combineLatest,
  distinctUntilChanged,
  map,
  takeUntil,
  Observable
} from 'rxjs'
import type { RangePlotRangeBarParams, RangePlotPluginParams, RangePlotExtendContext } from '../types'
import { DEFAULT_RANGE_PLOT_RANGE_BAR_PARAMS } from '../defaults'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import { defineLayer, validateObject } from '@orbcharts/core'
import { createBaseRangeBar } from '../../../baseLayers/BaseRangeBar'
import { createBaseRangeBarCanvas } from '../../../baseLayers/BaseRangeBarCanvas'
import { isDimensionsParam, resolveDimensionIndexes } from '../../../utils/dimensions'

const pluginName = 'RangePlot'
const layerName = 'RangeBar'

/** 向 Plugin 回報此 layer 使用的維度（數值軸的範圍依顯示中的 layer 使用的維度計算），layer 關閉時撤回 */
function reportValueDimensions ({ context, layerParams$, destroy$ }: {
  context: RangePlotExtendContext
  layerParams$: Observable<RangePlotRangeBarParams>
  destroy$: Subject<unknown>
}) {
  combineLatest({
    params: layerParams$,
    dimensionNames: context.dimensionNames$
  }).pipe(
    takeUntil(destroy$),
    map(({ params, dimensionNames }) => resolveDimensionIndexes(params.rangeDimensions, dimensionNames, 2)),
    distinctUntilChanged((a, b) => a.join() === b.join())
  ).subscribe(indexes => context.updateValueDimensions(layerName, indexes))
}

export const RangeBar = defineLayer<RangePlotExtendContext, RangePlotPluginParams, RangePlotRangeBarParams>({
  name: layerName,
  defaultParams: DEFAULT_RANGE_PLOT_RANGE_BAR_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC,
  initShow: true,
  validator: (params) => {
    return validateObject(params, {
      rangeDimensions: {
        toBe: '"auto" | [string | number, string | number]',
        test: (value: any) => isDimensionsParam(value, 2)
      },
      barWidth: {
        toBe: 'number | "auto"',
        test: (value: any) => typeof value === 'number' || value === 'auto'
      },
      barPadding: {
        toBeTypes: ['number']
      },
      barGroupPadding: {
        toBe: 'number | "auto"',
        test: (value: any) => typeof value === 'number' || value === 'auto'
      },
      barRadius: {
        toBeTypes: ['number', 'boolean']
      }
    })
  },
  // 依 RangePlot 的 graphicRenderer 參數使用 svg 或 canvas 繪製
  setup: {
    svg: ({ svgG, pluginParams$, layerParams$, context }) => {
      const destroy$ = new Subject()

      context.layout$.pipe(takeUntil(destroy$)).subscribe(layout => {
        d3.select(svgG).attr('transform', `translate(${layout.left}, ${layout.top})`)
      })

      reportValueDimensions({ context, layerParams$, destroy$ })

      const unsubscribe = createBaseRangeBar({
        selection: d3.select(svgG),
        pluginName,
        layerName,
        visibleComputedData$: context.visibleComputedData$,
        params$: layerParams$,
        styles$: pluginParams$.pipe(map(params => params.styles)),
        gridHighlight$: context.gridHighlight$,
        containerPosition$: context.gridContainerPosition$,
        containerSize$: context.containerSize$,
        layout$: context.layout$,
        ordinalScale$: context.ordinalScale$,
        valueScale$: context.valueScale$,
        eventTrigger$: context.eventTrigger$
      })

      return () => {
        destroy$.next(undefined)
        unsubscribe()
        context.updateValueDimensions(layerName, null)
      }
    },
    canvas: ({ canvas, pluginParams$, layerParams$, context }) => {
      const destroy$ = new Subject()

      reportValueDimensions({ context, layerParams$, destroy$ })

      const unsubscribe = createBaseRangeBarCanvas({
        canvas,
        pluginName,
        layerName,
        size$: context.size$,
        visibleComputedData$: context.visibleComputedData$,
        params$: layerParams$,
        styles$: pluginParams$.pipe(map(params => params.styles)),
        gridHighlight$: context.gridHighlight$,
        containerPosition$: context.gridContainerPosition$,
        containerSize$: context.containerSize$,
        layout$: context.layout$,
        ordinalScale$: context.ordinalScale$,
        valueScale$: context.valueScale$,
        eventTrigger$: context.eventTrigger$
      })

      return () => {
        destroy$.next(undefined)
        unsubscribe()
        context.updateValueDimensions(layerName, null)
      }
    }
  }
})
