import { createFramePlayback, createPlaybackButton } from '../../../utils/framePlayback'
import { select } from 'd3'
import { BehaviorSubject, combineLatest, debounceTime, distinctUntilChanged, map, Subject, takeUntil } from 'rxjs'
import { defineSVGLayer, validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_INFO } from '../../../const/layerIndex'
import { createDateFormatter } from '../../../utils/format'
import { getColor } from '../../../utils/orbchartsUtils'
import { DEFAULT_FRAME_PLAYER_PARAMS } from '../defaults'
import { collectFrames } from '../scatterSequence'
import type { ScatterPlotExtendContext, ScatterPlotPluginParams, ScatterPlotFramePlayerParams } from '../types'

export const FramePlayer = defineSVGLayer<ScatterPlotExtendContext, ScatterPlotPluginParams, ScatterPlotFramePlayerParams>({
  name: 'FramePlayer', defaultParams: DEFAULT_FRAME_PLAYER_PARAMS, initShow: false, layerIndex: LAYER_INDEX_OF_INFO,
  validator: p => validateObject(p, {
    frameInterval: { toBe: 'positive integer', test: v => Number.isInteger(v) && v > 0 && v <= 2147483647 }
  }),
  setup: ({ svgG, context, pluginParams$, layerParams$ }) => {
    const destroy$ = new Subject<void>()
    const root = select(svgG)
    const label = root.append('text').attr('text-anchor', 'end').attr('pointer-events', 'none')
      .attr('dominant-baseline', 'hanging').attr('font-family', 'sans-serif').attr('opacity', 0.55)
    let frames: number[] = []
    let dimensionIndex = -1
    let current = 0
    let format: (value: number) => string = String
    function update() {
      const value = frames[current]
      label.text(value == null ? '' : format(value))
      context.setFrame({ index: dimensionIndex, value })
    }
    const player = createFramePlayback(() => current, i => { current = i; update() })
    const button = createPlaybackButton(svgG, player.toggle)
    const available$ = new BehaviorSubject(false)
    combineLatest({ layout: context.layout$, theme: context.theme$, fontSize: context.fontSizePx$,
      locale: context.locale$, playing: player.playing$, available: available$ })
      .pipe(takeUntil(destroy$)).subscribe(({ layout, theme, fontSize, locale, playing, available }) => {
        const right = layout.left + layout.width - 8
        label.attr('x', right).attr('y', layout.top + 5).attr('font-size', fontSize * 2.3)
          .attr('fill', getColor('primary', theme))
        button.render(right - 30, layout.top + fontSize * 2.6 + 8, theme, locale, available, playing)
      })
    combineLatest({
      data: context.visibleComputedData$, dimension: pluginParams$.pipe(map(p => p.frameDimension), distinctUntilChanged()),
      loop: pluginParams$.pipe(map(p => p.loop), distinctUntilChanged()),
      autoplay: pluginParams$.pipe(map(p => p.autoplay), distinctUntilChanged()),
      params: layerParams$, encoding: context.encoding$, locale: context.locale$
    }).pipe(debounceTime(0), takeUntil(destroy$)).subscribe(({ data, dimension, params, encoding, locale, autoplay, loop }) => {
      root.attr('display', dimension === 'none' ? 'none' : null)
      if (dimension === 'none') {
        player.configure(-1, params.frameInterval, false, autoplay, true)
        available$.next(false)
        frames = []
        context.setFrame(null)
        return
      }
      const next = collectFrames(data, dimension)
      const reset = dimensionIndex !== next.index || !next.values.includes(frames[current])
      const previous = frames[current]
      current = next.index === dimensionIndex ? Math.max(0, next.values.indexOf(previous)) : 0
      frames = next.values
      dimensionIndex = next.index
      available$.next(frames.length > 1)
      format = encoding.multivariate[next.index]?.type === 'time'
        ? v => createDateFormatter('auto', locale)(new Date(v)) : String
      update()
      player.configure(frames.length - 1, params.frameInterval, loop, autoplay, reset)
    })
    return () => {
      player.destroy()
      destroy$.next()
      context.setFrame(null)
      label.remove()
      button.remove()
    }
  }
})
