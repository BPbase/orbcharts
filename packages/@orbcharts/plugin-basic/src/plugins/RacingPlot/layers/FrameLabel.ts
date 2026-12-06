import { createPlaybackButton } from '../../../utils/framePlayback'
import * as d3 from 'd3'
import {
  combineLatest, Subject,
  takeUntil
} from 'rxjs'
import type { RacingPlotFrameLabelParams, RacingPlotPluginParams } from '../types'
import { DEFAULT_RACING_PLOT_FRAME_LABEL_PARAMS } from '../defaults'
import { LAYER_INDEX_OF_LABEL } from '../../../const/layerIndex'
import { defineSVGLayer } from '@orbcharts/core'
import type { RacingPlotExtendContext } from '../types'
import { createBaseFrameLabel } from '../../../baseLayers/BaseFrameLabel'
import { validateObject } from '@orbcharts/core'

const pluginName = 'RacingPlot'
const layerName = 'FrameLabel'

export const FrameLabel = defineSVGLayer<RacingPlotExtendContext, RacingPlotPluginParams, RacingPlotFrameLabelParams>({
  name: layerName,
  defaultParams: DEFAULT_RACING_PLOT_FRAME_LABEL_PARAMS,
  layerIndex: LAYER_INDEX_OF_LABEL,
  initShow: true,
  validator: (params) => {
    const result = validateObject(params, {
      renderFn: {
        toBeTypes: ['Function']
      },
      textAttrs: {
        toBe: 'Array<{ [key: string]: string | number }>',
        test: (value: any) => {
          return Array.isArray(value)
            && value.every((item: any) => {
              return typeof item === 'object'
                && item !== null
                && !Array.isArray(item)
                && Object.values(item).every(v => typeof v === 'string' || typeof v === 'number')
            })
        }
      },
      textStyles: {
        toBe: 'Array<{ [key: string]: string | number }>',
        test: (value: any) => {
          return Array.isArray(value)
            && value.every((item: any) => {
              return typeof item === 'object'
                && item !== null
                && !Array.isArray(item)
                && Object.values(item).every(v => typeof v === 'string' || typeof v === 'number')
            })
        }
      },
      paddingRight: {
        toBeTypes: ['number']
      },
      paddingBottom: {
        toBeTypes: ['number']
      }
    })
    return result
  },
  setup: ({ svgG, pluginParams$, layerParams$, context }) => {
    const destroy$ = new Subject<void>()

    context.layout$.pipe(takeUntil(destroy$)).subscribe(layout => {
      d3.select(svgG).attr('transform', `translate(${layout.left}, ${layout.top})`)
    })

    const button = createPlaybackButton(svgG, context.togglePlayback)
    combineLatest([context.layout$, context.theme$, context.locale$, context.playing$, context.maxFrameIndex$])
      .pipe(takeUntil(destroy$)).subscribe(([layout, theme, locale, playing, max]) => {
        button.render(layout.width - 38, 5, theme, locale, max > 0, playing)
      })

    const unsubscribe = createBaseFrameLabel({
      selection: d3.select(svgG),
      pluginName,
      layerName,
      computedData$: context.computedData$,
      currentFrameIndex$: context.currentFrameIndex$,
      currentFrameLabel$: context.currentFrameLabel$,
      fullParams$: layerParams$,
      containerPosition$: context.gridContainerPosition$,
      containerSize$: context.containerSize$
    })

    return () => {
      destroy$.next()
      unsubscribe()
      button.remove()
    }
  }
})
