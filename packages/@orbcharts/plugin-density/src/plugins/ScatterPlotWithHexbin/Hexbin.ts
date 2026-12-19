import { hasHighlightMember } from '../../../../../shared/highlight'
import { createHighlightMotion } from '../../../../../shared/highlightMotion'
import { createMarkEnter } from '../../../../../shared/markEnter'
import { combineLatest, debounceTime, Subject, takeUntil } from 'rxjs'
import { defineLayer, validateObject } from '@orbcharts/core'
import type { EventType, LayerSetupProps } from '@orbcharts/core'
import { DEFAULT_SCATTER_PLOT_PARAMS, scatterPlotPanels } from '@orbcharts/plugin-basic'
import type { ScatterPlotExtendContext, ScatterPlotPluginParams } from '@orbcharts/plugin-basic'
import { DEFAULT_HEXBIN_PARAMS } from './defaults'
import { buildHexPanels, type HexCell } from './scene'
import { createBinKeys } from './binKeys'
import { svgRenderer, canvasRenderer } from './renderers'
import type { HexbinParams } from './types'

type Props = LayerSetupProps<'svg' | 'canvas', ScatterPlotExtendContext, ScatterPlotPluginParams, HexbinParams>

function setup (props: Props) {
  const { context } = props
  const destroy$ = new Subject<void>()
  let hover: { cell: HexCell, event: MouseEvent } | undefined
  let highlighted = new Set<string>()
  let styles = DEFAULT_SCATTER_PLOT_PARAMS.styles
  const enter = createMarkEnter(draw)
  const binKeys = createBinKeys()
  let keys = new Map<HexCell, string>()
  let previousMax = -1

  const motion = createHighlightMotion(draw)
  function draw () {
    renderer.draw(cell => enter.alpha(keys.get(cell)!) * motion.getOpacity(keys.get(cell)!))
  }
  function updateHighlight () {
    const active: string[] = []
    const binHover = hover && styles.highlightTarget === 'datum'
    for (const [cell, key] of keys) {
      if (binHover ? hover!.cell === cell : hasHighlightMember(cell.members, highlighted)) active.push(key)
    }
    motion.update(active, styles, !!binHover || highlighted.size > 0)
  }
  function emit (eventName: EventType, cell: HexCell, event: MouseEvent) {
    if (eventName === 'mouseover') hover = { cell, event }
    if (eventName === 'mouseout') hover = undefined
    context.eventTrigger$.next({ pluginName: 'ScatterPlot', layerName: 'Hexbin', eventName, target: cell.target, data: { highlightMembers: cell.members }, event })
    if (eventName === 'mouseover' || eventName === 'mouseout') updateHighlight()
  }
  function clearHover () {
    if (hover) emit('mouseout', hover.cell, hover.event)
  }
  const renderer = 'canvas' in props ? canvasRenderer(props.canvas, emit) : svgRenderer(props.svgG, emit)
  combineLatest([context.highlight$, props.pluginParams$]).pipe(takeUntil(destroy$)).subscribe(([rows, params]) => {
    styles = params.styles
    highlighted = new Set(rows.map(d => d.id))
    updateHighlight()
  })

  combineLatest({
    panels: scatterPlotPanels(context), params: props.layerParams$, theme: context.theme$,
    size: context.size$, locale: context.locale$
  }).pipe(debounceTime(0), takeUntil(destroy$)).subscribe(({ panels, params, theme, size, locale }) => {
    // Scale and viewport updates can arrive separately. A stale scale would
    // temporarily clip edge observations and make their bins appear new.
    if (panels.some(panel => panel.xScale.range()[1] !== panel.width || panel.yScale.range()[0] !== panel.height)) return
    clearHover()
    const scene = buildHexPanels(panels, params.radius, theme, locale, params.countLabel)
    let max = 0
    for (const panel of scene) for (const cell of panel.cells) max = Math.max(max, cell.members.length)
    if (max !== previousMax) {
      previousMax = max
      context.setCountDomain?.(max ? [0, max] : null)
    }
    renderer.update(scene, size, params.radius)
    keys = binKeys(scene)
    updateHighlight()
    enter.update([...keys.values()], styles.transitionDuration, t => t)
  })
  return () => {
    destroy$.next()
    enter.stop()
    clearHover()
    motion.stop()
    context.setCountDomain?.(null)
    renderer.destroy()
  }
}

/** 以可見觀測值的筆數繪製六角箱；使用 ScatterPlot 的座標、分面與縮放。 */
export const Hexbin = defineLayer<ScatterPlotExtendContext, ScatterPlotPluginParams, HexbinParams>({
  name: 'Hexbin', layerIndex: 3, initShow: false, defaultParams: DEFAULT_HEXBIN_PARAMS,
  validator: p => validateObject(p, {
    countLabel: { toBe: 'string', test: value => typeof value === 'string' },
    radius: { toBe: '有限正數', test: value => Number.isFinite(value) && value > 0 }
  }),
  setup: { svg: setup, canvas: setup }
})
