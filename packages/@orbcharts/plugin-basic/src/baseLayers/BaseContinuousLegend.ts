import type { NumberFormat } from '../types/PluginParams'
import * as d3 from 'd3'
import {
  combineLatest,
  map,
  debounceTime,
  takeUntil,
  distinctUntilChanged,
  Observable,
  Subject } from 'rxjs'
import { createColorInterpolator } from '@orbcharts/core'
import type { ColorType, Theme } from '@orbcharts/core'
import type { BaseLayerFn } from '../types/BaseLayer'
import type { Layout, Padding } from '../types/PluginParams'
import type { Placement } from '../types'
import { isSamePadding, ZERO_PADDING } from '../utils/requiredPadding'
import { createClassName, createUniID, getColor } from '../utils/orbchartsUtils'
import { measureTextWidth } from '../utils/commonUtils'
import { parseTickFormatValue } from '../utils/d3Utils'

/**
 * 連續色條圖例：encoding.color.by 為 'value' 時，以漸層色條顯示數值範圍與對應的顏色。
 * 位置規則與分類圖例（BaseLegend）相同：依 placement 貼齊圖表邊緣，並回報佔用的空間。
 */
export interface BaseContinuousLegendParams {
  placement: Placement
  padding: number
  backgroundColorType: ColorType
  strokeColorType: ColorType
  textColorType: ColorType
  gap: number
  // 色條的粗細
  barThickness: number
  valueFormat: NumberFormat
}

export interface ContinuousLegendScale {
  scale: 'sequential' | 'diverging'
  colors: string[]
  domain: [number, number]
  midpoint: number
}

interface BaseContinuousLegendContext {
  selection: d3.Selection<any, unknown, any, unknown>
  pluginName: string
  layerName: string
  scale$: Observable<ContinuousLegendScale>
  params$: Observable<BaseContinuousLegendParams>
  layout$: Observable<Layout>
  theme$: Observable<Theme>
  fontSizePx$: Observable<number>
  onOccupiedPaddingChange?: (padding: Padding) => void
}

// 色條長度：圖表該邊長度的 30%，限制在 120 ~ 240px
const BAR_LENGTH_RATIO = 0.3
const BAR_LENGTH_MIN = 120
const BAR_LENGTH_MAX = 240
// 漸層取樣數：SVG 漸層在 sRGB 插值，以較多的停駐點模擬 OKLab 插值
const GRADIENT_STOPS = 16
const LABEL_GAP = 4

interface LabelDatum {
  text: string
  x: number
  y: number
  anchor: 'start' | 'middle' | 'end'
  baseline: 'hanging' | 'middle' | 'auto'
}

interface CardGeometry {
  x: number
  y: number
  width: number
  height: number
  barX: number
  barY: number
  barWidth: number
  barHeight: number
  isHorizontal: boolean
  labels: LabelDatum[]
}

function resolvePosition (placement: Placement): { edge: 'top' | 'bottom' | 'left' | 'right', justify: 'start' | 'center' | 'end' } {
  const [edge, justify] = placement.split('-') as ['top' | 'bottom' | 'left' | 'right', ('start' | 'end')?]
  return { edge, justify: justify ?? 'center' }
}

function formatValue (value: number, valueFormat: BaseContinuousLegendParams['valueFormat']) {
  return String(parseTickFormatValue(value, valueFormat))
}

function computeGeometry ({ scale, params, layout, fontSizePx }: {
  scale: ContinuousLegendScale
  params: BaseContinuousLegendParams
  layout: Layout
  fontSizePx: number
}): CardGeometry {
  const { edge, justify } = resolvePosition(params.placement)
  const isHorizontal = edge === 'top' || edge === 'bottom'
  const edgeLength = isHorizontal ? layout.rootWidth : layout.rootHeight
  const barLength = Math.min(BAR_LENGTH_MAX, Math.max(BAR_LENGTH_MIN, edgeLength * BAR_LENGTH_RATIO))
  const gap = params.gap

  const [min, max] = scale.domain
  const values = scale.scale === 'diverging' ? [min, scale.midpoint, max] : [min, max]
  const texts = values.map(value => formatValue(value, params.valueFormat))
  const maxTextWidth = Math.max(...texts.map(text => measureTextWidth(text, fontSizePx)))
  // 位置比例（0 ~ 1）：diverging 的中點依其數值位置，不一定在正中間
  const ratioOf = (value: number) => max === min ? 0.5 : (value - min) / (max - min)

  let width: number
  let height: number
  let barX: number
  let barY: number
  let barWidth: number
  let barHeight: number
  let labels: LabelDatum[]
  if (isHorizontal) {
    // 色條在上、數值在下（左小右大）
    width = barLength + gap * 2
    height = gap + params.barThickness + LABEL_GAP + fontSizePx + gap
    barX = gap
    barY = gap
    barWidth = barLength
    barHeight = params.barThickness
    labels = values.map((value, i) => ({
      text: texts[i],
      x: barX + barLength * ratioOf(value),
      y: barY + barHeight + LABEL_GAP,
      anchor: i === 0 ? 'start' : i === values.length - 1 ? 'end' : 'middle',
      baseline: 'hanging'
    }))
  } else {
    // 色條在左、數值在右（上大下小）
    width = gap + params.barThickness + LABEL_GAP + maxTextWidth + gap
    height = barLength + gap * 2
    barX = gap
    barY = gap
    barWidth = params.barThickness
    barHeight = barLength
    labels = values.map((value, i) => ({
      text: texts[i],
      x: barX + barWidth + LABEL_GAP,
      y: barY + barLength * (1 - ratioOf(value)),
      anchor: 'start',
      baseline: i === 0 ? 'auto' : i === values.length - 1 ? 'hanging' : 'middle'
    }))
  }

  const alignStart = params.padding
  const alignCenter = (edgeLength - (isHorizontal ? width : height)) / 2
  const alignEnd = edgeLength - params.padding - (isHorizontal ? width : height)
  const along = justify === 'start' ? alignStart : justify === 'end' ? alignEnd : alignCenter
  let x: number
  let y: number
  if (edge === 'top') {
    x = along
    y = params.padding
  } else if (edge === 'bottom') {
    x = along
    y = layout.rootHeight - params.padding - height
  } else if (edge === 'left') {
    x = params.padding
    y = along
  } else {
    x = layout.rootWidth - params.padding - width
    y = along
  }

  return { x, y, width, height, barX, barY, barWidth, barHeight, isHorizontal, labels }
}

export const createBaseContinuousLegend: BaseLayerFn<BaseContinuousLegendContext> = ({
  selection,
  pluginName,
  layerName,
  scale$,
  params$,
  layout$,
  theme$,
  fontSizePx$,
  onOccupiedPaddingChange
}) => {
  const destroy$ = new Subject<void>()
  const cardClassName = createClassName(pluginName, layerName, 'continuous-card')
  const gradientId = createUniID(pluginName, layerName, 'continuous-gradient')

  const geometry$ = combineLatest({
    scale: scale$,
    params: params$,
    layout: layout$,
    fontSizePx: fontSizePx$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0),
    map(data => ({ ...data, geometry: computeGeometry(data) }))
  )

  combineLatest({
    data: geometry$,
    theme: theme$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(({ data, theme }) => {
    const { geometry, scale, params } = data
    const card = selection
      .selectAll<SVGGElement, CardGeometry>(`g.${cardClassName}`)
      .data([geometry])
      .join('g')
      .classed(cardClassName, true)
      .attr('transform', d => `translate(${d.x}, ${d.y})`)

    card.selectAll('rect.background')
      .data([geometry])
      .join('rect')
      .classed('background', true)
      .attr('width', d => d.width)
      .attr('height', d => d.height)
      .attr('fill', getColor(params.backgroundColorType, theme))
      .attr('stroke', getColor(params.strokeColorType, theme))

    // 漸層：以 OKLab 插值取樣多個停駐點
    const interpolate = createColorInterpolator(scale.colors)
    const stops = d3.range(GRADIENT_STOPS + 1).map(i => i / GRADIENT_STOPS)
    const gradient = card.selectAll<SVGDefsElement, unknown>('defs')
      .data([null])
      .join('defs')
      .selectAll<SVGLinearGradientElement, CardGeometry>('linearGradient')
      .data([geometry])
      .join('linearGradient')
      .attr('id', gradientId)
      .attr('x1', 0)
      .attr('y1', d => d.isHorizontal ? 0 : 1)
      .attr('x2', d => d.isHorizontal ? 1 : 0)
      .attr('y2', 0)
    gradient.selectAll('stop')
      .data(stops)
      .join('stop')
      .attr('offset', t => t)
      .attr('stop-color', t => interpolate(t))

    card.selectAll('rect.bar')
      .data([geometry])
      .join('rect')
      .classed('bar', true)
      .attr('x', d => d.barX)
      .attr('y', d => d.barY)
      .attr('width', d => d.barWidth)
      .attr('height', d => d.barHeight)
      .attr('fill', `url(#${gradientId})`)

    card.selectAll<SVGTextElement, LabelDatum>('text.value')
      .data(geometry.labels)
      .join('text')
      .classed('value', true)
      .attr('x', d => d.x)
      .attr('y', d => d.y)
      .attr('text-anchor', d => d.anchor)
      .attr('dominant-baseline', d => d.baseline)
      .attr('font-size', theme.fontSize)
      .attr('fill', getColor(params.textColorType, theme))
      .text(d => d.text)
  })

  // 佔用空間：同分類圖例 = 卡片離邊緣的距離 + 卡片尺寸 + 與繪圖內容的間距
  if (onOccupiedPaddingChange) {
    geometry$.pipe(
      map(({ geometry, params }) => {
        const { edge } = resolvePosition(params.placement)
        const size = geometry.isHorizontal ? geometry.height : geometry.width
        return { ...ZERO_PADDING, [edge]: Math.ceil(size + params.padding * 2) } as Padding
      }),
      distinctUntilChanged(isSamePadding),
      takeUntil(destroy$)
    ).subscribe(padding => onOccupiedPaddingChange(padding))
  }

  return () => {
    destroy$.next()
    selection.selectAll(`g.${cardClassName}`).remove()
  }
}
