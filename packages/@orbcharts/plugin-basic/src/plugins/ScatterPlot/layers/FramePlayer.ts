import { select } from 'd3'
import { combineLatest, debounceTime, distinctUntilChanged, map, Subject, takeUntil } from 'rxjs'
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
    const button = root.append('g').attr('role', 'button').attr('tabindex', 0)
      .attr('pointer-events', 'all').style('cursor', 'pointer')
    button.append('rect').attr('width', 30).attr('height', 28).attr('rx', 4)
    const icon = button.append('path').attr('pointer-events', 'none')
    let frames: number[] = []
    let dimensionIndex = -1
    let current = 0
    let interval = 1000
    let timer: ReturnType<typeof setInterval> | undefined
    let format: (value: number) => string = String
    let chinese = false

    function update() {
      const value = frames[current]
      label.text(value == null ? '' : format(value))
      context.setFrame({ index: dimensionIndex, value })
      button.attr('display', frames.length < 2 ? 'none' : null)
        .attr('aria-label', timer == null ? (chinese ? '播放' : 'Play') : (chinese ? '暫停' : 'Pause'))
      icon.attr('d', timer == null ? 'M11,7L22,14L11,21Z' : 'M9,7h4v14H9z M17,7h4v14h-4z')
    }
    function stop() {
      clearInterval(timer)
      timer = undefined
    }
    function toggle() {
      if (frames.length < 2) return
      if (timer != null) {
        stop()
      } else {
        if (current === frames.length - 1) current = 0
        timer = setInterval(() => {
          current++
          if (current >= frames.length - 1) stop()
          update()
        }, interval)
      }
      update()
    }
    button.on('click', toggle).on('keydown', (event: KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        toggle()
      }
    })

    combineLatest({ layout: context.layout$, theme: context.theme$, fontSize: context.fontSizePx$ })
      .pipe(takeUntil(destroy$)).subscribe(({ layout, theme, fontSize }) => {
        const right = layout.left + layout.width - 8
        label.attr('x', right).attr('y', layout.top + 5).attr('font-size', fontSize * 2.3)
          .attr('fill', getColor('primary', theme))
        button.attr('transform', `translate(${right - 30},${layout.top + fontSize * 2.6 + 8})`)
        button.select('rect').attr('fill', getColor('background', theme)).attr('stroke', getColor('secondary', theme))
        icon.attr('fill', getColor('primary', theme))
      })
    combineLatest({
      data: context.visibleComputedData$, dimension: pluginParams$.pipe(map(p => p.frameDimension), distinctUntilChanged()),
      params: layerParams$, encoding: context.encoding$, locale: context.locale$
    }).pipe(debounceTime(0), takeUntil(destroy$)).subscribe(({ data, dimension, params, encoding, locale }) => {
      stop()
      root.attr('display', dimension === 'none' ? 'none' : null)
      if (dimension === 'none') {
        frames = []
        context.setFrame(null)
        return
      }
      const next = collectFrames(data, dimension)
      const previous = frames[current]
      current = next.index === dimensionIndex ? Math.max(0, next.values.indexOf(previous)) : 0
      frames = next.values
      dimensionIndex = next.index
      interval = params.frameInterval
      chinese = locale.startsWith('zh')
      format = encoding.multivariate[next.index]?.type === 'time'
        ? v => createDateFormatter('auto', locale)(new Date(v)) : String
      update()
    })
    return () => {
      stop()
      destroy$.next()
      context.setFrame(null)
      button.on('click', null).on('keydown', null)
    }
  }
})
