import * as d3 from 'd3'
import { combineLatest, debounceTime, takeUntil, type Observable, Subject } from 'rxjs'
import type { Theme } from '@orbcharts/core'
import type { BaseLayerFn } from '../types/BaseLayer'
import type { Layout, Padding } from '../types/PluginParams'
import { isSamePadding, ZERO_PADDING } from '../utils/requiredPadding'
import { createClassName, getColor } from '../utils/orbchartsUtils'
import { measureTextWidth } from '../utils/commonUtils'
import type { LegendLegendParams } from '../plugins/Legend/types'
import { symbolSize, type LegendEntry } from '../plugins/Legend/symbols'
import { legendPosition, packLegend, resolvePosition } from './legendLayout'

interface BaseLegendContext {
  selection: d3.Selection<SVGGElement, unknown, null, undefined>
  pluginName: string
  layerName: string
  legendItems$: Observable<LegendEntry[]>
  baseLegendParams$: Observable<LegendLegendParams>
  layout$: Observable<Layout>
  theme$: Observable<Theme>
  fontSizePx$: Observable<number>
  onOccupiedPaddingChange?: (padding: Padding) => void
}

interface Item extends LegendEntry {
  swatch: { width: number, height: number }
  width: number
  height: number
  textX: number
}

function drawSymbol(element: SVGGElement, item: Item, radius: number, background: string) {
  const { shape, swatch: { width: w, height: h } } = item
  const g = d3.select(element).attr('data-symbol', shape).attr('color', item.color)
    .attr('transform', 'translate(0,' + (item.height - h) / 2 + ')')
  g.selectAll('*').remove()
  if (!w || !h) return
  if (shape === 'rect') {
    g.append('rect').attr('width', w).attr('height', h).attr('rx', radius).attr('fill', item.color)
    return
  }
  if (shape === 'triangle') {
    g.append('path').attr('d', 'M0,' + h + 'L' + w / 2 + ',0L' + w + ',' + h + 'Z').attr('fill', item.color)
    return
  }
  const area = shape === 'area'
  const simplePoint = shape === 'circle' || shape === 'hollowCircle'
  const marker = area ? item.marker : shape === 'line' ? undefined
    : shape === 'hollowCircle' || shape === 'lineHollowCircle' ? 'hollowCircle' : 'circle'
  const diameter = Math.min(w, h, simplePoint ? Infinity : 10)
  const y = area ? (marker ? diameter / 2 : Math.min(h / 2, 1)) : h / 2
  if (area) {
    g.append('rect').attr('y', y).attr('width', w).attr('height', h - y)
      .attr('fill', item.color).attr('fill-opacity', 0.35)
  }
  if (!simplePoint && (!area || item.outline !== false)) {
    g.append('line').attr('x2', w).attr('y1', y).attr('y2', y).attr('stroke', item.color)
      .attr('stroke-width', shape === 'line' ? h : Math.min(h, 2))
      .attr('stroke-dasharray', item.dash ?? null)
  }
  if (marker) {
    const hollow = marker === 'hollowCircle'
    const stroke = hollow ? Math.min(diameter / 2, 2) : 0
    g.append('circle').attr('cx', w / 2).attr('cy', y).attr('r', (diameter - stroke) / 2)
      .attr('fill', hollow ? background : item.color).attr('stroke', item.color).attr('stroke-width', stroke)
  }
}

export const createBaseLegend: BaseLayerFn<BaseLegendContext> = ({
  pluginName, layerName, selection, legendItems$, baseLegendParams$, layout$, theme$, fontSizePx$, onOccupiedPaddingChange
}) => {
  const className = (part: string) => createClassName(pluginName, layerName, part)
  const root = selection.append('g').attr('class', className('root-position'))
  const card = root.append('g').attr('class', className('legend-card'))
  const background = card.append('rect')
  const list = card.append('g').attr('class', className('legend-list'))
  const destroy$ = new Subject<void>()
  let lastPadding: Padding | undefined

  combineLatest([legendItems$, baseLegendParams$, layout$, theme$, fontSizePx$]).pipe(
    debounceTime(0), takeUntil(destroy$)
  ).subscribe(([entries, params, layout, theme, font]) => {
    const { gap, padding, placement } = params
    const { edge } = resolvePosition(placement)
    const horizontal = edge === 'top' || edge === 'bottom'
    const limit = (horizontal ? layout.rootWidth : layout.rootHeight) - 2 * (padding + gap)
    const seen = new Set<string>()
    const items: Item[] = []
    for (const entry of entries) {
      if (seen.has(entry.label)) continue
      seen.add(entry.label)
      const label = entry.label || ' - '
      const swatch = symbolSize(entry.shape, params)
      const textX = swatch.width + font / 2
      items.push({ ...entry, label, swatch, textX, width: textX + measureTextWidth(label, font), height: Math.max(font, swatch.height) })
    }

    const packed = packLegend(items, horizontal, limit, gap)
    const width = packed.width + 2 * gap
    const height = packed.height + 2 * gap
    const { x, y } = legendPosition(placement, padding, layout, width, height)
    const transform = 'translate(' + x + ',' + y + ')'
    if (!card.attr('transform')) card.attr('transform', transform)
    else card.transition().attr('transform', transform)
    background.attr('width', width).attr('height', height)
      .attr('fill', getColor(params.backgroundColorType, theme)).attr('stroke', getColor(params.strokeColorType, theme))
    list.attr('transform', 'translate(' + gap + ',' + gap + ')')
    const groups = list.selectAll<SVGGElement, typeof packed.placed[number]>('g.' + className('legend-item'))
      .data(packed.placed).join('g').attr('class', className('legend-item')).attr('cursor', 'default')
      .attr('transform', d => 'translate(' + d.x + ',' + d.y + ')')
    const hollowFill = getColor(params.backgroundColorType === 'none' ? 'background' : params.backgroundColorType, theme)
    groups.selectAll<SVGGElement, Item>('g').data(d => [d]).join('g')
      .each(function (d) { drawSymbol(this, d, params.symbolRectRadius, hollowFill) })
    groups.selectAll<SVGTextElement, Item>('text').data(d => [d]).join('text')
      .attr('dominant-baseline', 'hanging').attr('x', d => d.textX).attr('y', d => (d.height - font) / 2)
      .attr('font-size', theme.fontSize)
      .attr('fill', d => params.textColorType === 'data' ? d.color : getColor(params.textColorType, theme))
      .text(d => d.label)

    const occupied = { ...ZERO_PADDING, [edge]: Math.ceil((horizontal ? height : width) + 2 * padding) }
    if (!lastPadding || !isSamePadding(lastPadding, occupied)) {
      lastPadding = occupied
      onOccupiedPaddingChange?.(occupied)
    }
  })
  return () => {
    destroy$.next()
    card.interrupt()
    root.remove()
  }
}
