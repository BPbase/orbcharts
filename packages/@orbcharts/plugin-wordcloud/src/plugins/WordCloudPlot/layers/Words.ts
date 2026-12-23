import { sameVisibility, seriesFilter } from '../../../../../../shared/visibleSeries'
import { nextHighlightHover } from '../../../../../../shared/highlight'
import { createHighlightMotion } from '../../../../../../shared/highlightMotion'
import { createMarkEnter } from '../../../../../../shared/markEnter'
import { combineLatest, debounceTime, distinctUntilChanged, map, scan, tap, skipWhile, Subject, switchMap, takeUntil } from 'rxjs'
import { defineLayer, validateObject } from '@orbcharts/core'
import type { EventData, EventType, LayerSetupProps, ModelDatumSeries } from '@orbcharts/core'
import { DEFAULT_WORD_CLOUD_PLOT_PLUGIN_PARAMS, DEFAULT_WORD_CLOUD_PLOT_WORDS_PARAMS } from '../defaults'
import { layoutWords, type CloudWord } from '../wordLayout'
import type { WordCloudPlotPluginParams, WordCloudPlotWordsParams } from '../types'
import { canvasRenderer, svgRenderer } from './wordRenderer'

export interface WordCloudContext {
  reportLegendRows: (rows: ModelDatumSeries[]) => void
  reportWordMatch: (matches: boolean) => void
}

type Props = LayerSetupProps<'svg' | 'canvas', WordCloudContext, WordCloudPlotPluginParams, WordCloudPlotWordsParams>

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
  const highlight = createHighlightMotion(draw)
  const enter = createMarkEnter(draw)
  function draw () {
    renderer.draw(w => enter.alpha(w.enterKey) * highlight.getOpacity(w.datum.id, 1))
  }
  function updateHighlight () {
    const ids = highlightId && words.some(w => w.datum.id === highlightId) ? [highlightId] : []
    context.reportWordMatch(ids.length > 0)
    highlight.update(ids, styles)
  }
  pluginParams$.pipe(takeUntil(destroy$)).subscribe(params => {
    styles = params.styles
    updateHighlight()
  })
  context.event$.pipe(
    scan(nextHighlightHover<EventData>, null),
    map(hover => hover?.target?.id),
    distinctUntilChanged(),
    takeUntil(destroy$)
  ).subscribe(id => {
    highlightId = id
    updateHighlight()
  })

  const dataset$ = pluginParams$.pipe(map(p => p.datasetIndex), distinctUntilChanged())
  const visible$ = pluginParams$.pipe(distinctUntilChanged((a, b) => sameVisibility(a, b)), map(p => seriesFilter(p)))
  const rows$ = combineLatest([context.seriesData$, dataset$, visible$]).pipe(
    map(([datasets, index, visible]) => (datasets[index] ?? []).flat().filter(visible)),
    tap(rows => context.reportLegendRows(rows))
  )
  const occupied$ = context.plugins$.pipe(
    skipWhile(plugins => !plugins.length || plugins.some(plugin =>
      plugin.name === 'Legend' && plugin.shownLayers.includes('Legend') && !plugin.shared?.occupiedPadding
    )),
    map(plugins => {
      const edges = { top: 0, right: 0, bottom: 0, left: 0 }
      for (const plugin of plugins) {
        const padding = plugin.shared?.occupiedPadding as Partial<typeof edges> | undefined
        if (!padding) continue
        for (const edge of ['top', 'right', 'bottom', 'left'] as const) {
          edges[edge] = Math.max(edges[edge], padding[edge] ?? 0)
        }
      }
      return edges
    }),
    distinctUntilChanged((a, b) => a.top === b.top && a.right === b.right && a.bottom === b.bottom && a.left === b.left)
  )
  combineLatest([rows$, context.size$, layerParams$, occupied$]).pipe(
    debounceTime(0),
    switchMap(([rows, size, params, edges]) => {
      const available = {
        width: Math.max(0, size.width - edges.left - edges.right),
        height: Math.max(0, size.height - edges.top - edges.bottom)
      }
      return layoutWords(rows, available, params).pipe(
        map(placed => ({
          placed: placed.map(word => ({ ...word, x: word.x + edges.left, y: word.y + edges.top })),
          size, family: params.fontFamily
        }))
      )
    }),
    takeUntil(destroy$)
  ).subscribe(({ placed, size, family }) => {
    clearHover()
    words = placed
    renderer.setWords(placed, size, family)
    updateHighlight()
    enter.update(placed.map(word => word.enterKey), styles.transitionDuration, t => t)
  })
  return () => {
    destroy$.next()
    highlight.stop()
    enter.stop()
    clearHover()
    renderer.destroy()
  }
}

export const Words = defineLayer<WordCloudContext, WordCloudPlotPluginParams, WordCloudPlotWordsParams>({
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
