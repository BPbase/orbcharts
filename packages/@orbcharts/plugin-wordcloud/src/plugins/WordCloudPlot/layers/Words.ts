import { combineLatest, debounceTime, distinctUntilChanged, filter, map, Subject, switchMap, takeUntil } from 'rxjs'
import { defineLayer, validateObject } from '@orbcharts/core'
import type { EventType, LayerSetupProps } from '@orbcharts/core'
import { DEFAULT_WORD_CLOUD_PLOT_PLUGIN_PARAMS, DEFAULT_WORD_CLOUD_PLOT_WORDS_PARAMS } from '../defaults'
import { layoutWords, type CloudWord } from '../wordLayout'
import type { WordCloudPlotPluginParams, WordCloudPlotWordsParams } from '../types'
import { canvasRenderer, svgRenderer } from './wordRenderer'

type Props = LayerSetupProps<'svg' | 'canvas', {}, WordCloudPlotPluginParams, WordCloudPlotWordsParams>

function setup (props: Props) {
  const { context, layerParams$, pluginParams$ } = props
  const destroy$ = new Subject<void>()
  let hovered: { word: CloudWord, event: MouseEvent } | undefined
  const emit = (eventName: EventType, word: CloudWord, event: MouseEvent) => {
    if (eventName === 'mouseover' || eventName === 'mousemove') hovered = { word, event }
    if (eventName === 'mouseout') hovered = undefined
    context.eventTrigger$.next({ pluginName: 'WordCloudPlot', layerName: 'Words', eventName, target: word.datum, event })
  }
  function clearHover () {
    if (hovered) emit('mouseout', hovered.word, hovered.event)
  }
  const renderer = 'canvas' in props ? canvasRenderer(props.canvas, emit) : svgRenderer(props.svgG, emit)
  let highlightId: string | undefined
  let words: CloudWord[] = []
  let styles = DEFAULT_WORD_CLOUD_PLOT_PLUGIN_PARAMS.styles
  let progress = 1
  let frame = 0
  function draw () {
    const highlight = words.some(w => w.datum.id === highlightId)
    renderer.draw(w => progress * (highlight && w.datum.id !== highlightId ? styles.unhighlightedOpacity : 1))
  }
  pluginParams$.pipe(takeUntil(destroy$)).subscribe(params => {
    styles = params.styles
    draw()
  })
  context.event$.pipe(
    filter(e => e.eventName === 'mouseover' || e.eventName === 'mouseout'),
    takeUntil(destroy$)
  ).subscribe(e => {
    highlightId = e.eventName === 'mouseover' ? e.target?.id : undefined
    draw()
  })

  const dataset$ = pluginParams$.pipe(map(p => p.datasetIndex), distinctUntilChanged())
  const visible$ = pluginParams$.pipe(map(p => p.visibleFilter), distinctUntilChanged())
  const rows$ = combineLatest([context.seriesData$, dataset$, visible$]).pipe(
    map(([datasets, index, visible]) => (datasets[index] ?? []).flat().filter(visible))
  )
  combineLatest([rows$, context.size$, layerParams$]).pipe(
    debounceTime(0),
    switchMap(([rows, size, params]) => layoutWords(rows, size, params).pipe(
      map(placed => ({ placed, size, family: params.fontFamily }))
    )),
    takeUntil(destroy$)
  ).subscribe(({ placed, size, family }) => {
    cancelAnimationFrame(frame)
    clearHover()
    words = placed
    renderer.setWords(placed, size, family)
    const duration = styles.transitionDuration
    const start = performance.now()
    const paint = (now: number) => {
      progress = duration > 0 && words.length ? Math.min(1, (now - start) / duration) : 1
      draw()
      if (progress < 1) frame = requestAnimationFrame(paint)
    }
    paint(start)
  })
  return () => {
    destroy$.next()
    cancelAnimationFrame(frame)
    clearHover()
    renderer.destroy()
  }
}

export const Words = defineLayer<{}, WordCloudPlotPluginParams, WordCloudPlotWordsParams>({
  name: 'Words',
  layerIndex: 4,
  initShow: true,
  defaultParams: DEFAULT_WORD_CLOUD_PLOT_WORDS_PARAMS,
  validator: p => validateObject(p, {
    fontSizeRange: { toBe: '兩個遞增或相等的正整數', test: v =>
      Array.isArray(v) && v.length === 2 && v.every(n => Number.isInteger(n) && n > 0) && v[0] <= v[1] },
    fontFamily: { toBe: '非空白字體家族', test: v => typeof v === 'string' && v.trim().length > 0 },
    wordPadding: { toBe: '非負數', test: v => Number.isFinite(v) && v >= 0 },
    rotationAngles: { toBe: '至少一個有限角度', test: v => Array.isArray(v) && v.length > 0 && v.every(Number.isFinite) }
  }),
  setup: { svg: setup, canvas: setup }
})
