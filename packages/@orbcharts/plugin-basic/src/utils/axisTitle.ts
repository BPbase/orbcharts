import { select } from 'd3'
import type { ColorType, Theme, ValidatorRules } from '@orbcharts/core'
import { placeAxisTitle, resolveAxisTitle, rotatedTitleBounds } from './axis/titleLayout'
import type { AxisPosition, Layout, Padding } from '../types/PluginParams'
import { ceilOverflow } from './requiredPadding'
import { getColor } from './orbchartsUtils'

export interface AxisTitleParams {
  /** 整條圖軸的標題，例如「年營收（億元）」。空字串隱藏標題。 */
  title: string
  /** 標題相對預設位置的水平與垂直位移（px）。 */
  titleOffset: [number, number]
  /** 標題使用的主題色，例如 primary 或 secondary。 */
  titleColorType: ColorType
}

export const defaultAxisTitle: AxisTitleParams = {
  title: '', titleOffset: [0, 0], titleColorType: 'primary'
}

export const axisTitleRules: ValidatorRules<AxisTitleParams> = {
  title: { toBeTypes: ['string'] },
  titleOffset: { toBe: '[x, y]', test: v => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite) },
  titleColorType: { toBeOption: 'ColorType' }
}

export interface PositionedAxisTitleParams extends AxisTitleParams {
  /** 標題沿軸的位置。'auto' 在一般直角座標軸選遠離交會處的一端，共用標題在整組外側置中。'start' 與 'end' 分別為左與右、上與下，不隨資料反向。'center' 放在刻度外側置中。 */
  titlePosition: 'auto' | 'start' | 'center' | 'end'
  /** 整段標題的順時針旋轉角度。'auto' 在左、右軸置中時分別為 −90°、90°，其他位置為 0°。 */
  titleRotate: number | 'auto'
  /** 以文字開頭、中央或末尾對齊定位點。'auto' 讓水平軸端點標題向內延伸，垂直軸端點向右延伸，置中時對齊文字中央。 */
  titleTextAnchor: 'auto' | 'start' | 'middle' | 'end'
  /** 標題與相鄰刻度或軸端的間距（px），預設 8，獨立於 tickPadding。 */
  titlePadding: number
}

export const defaultPositionedAxisTitle: PositionedAxisTitleParams = {
  ...defaultAxisTitle, titlePosition: 'auto', titleRotate: 'auto', titleTextAnchor: 'auto', titlePadding: 8
}

export const positionedAxisTitleRules: ValidatorRules<PositionedAxisTitleParams> = {
  ...axisTitleRules,
  titlePosition: { toBe: 'auto | start | center | end', test: v => ['auto', 'start', 'center', 'end'].includes(v) },
  titleRotate: { toBe: 'number | "auto"', test: v => v === 'auto' || Number.isFinite(v) },
  titleTextAnchor: { toBe: 'auto | start | middle | end', test: v => ['auto', 'start', 'middle', 'end'].includes(v) },
  titlePadding: { toBe: 'non-negative number', test: v => Number.isFinite(v) && v >= 0 }
}

/** Measure the mounted SVG text once, in unrotated local coordinates. */
export function drawAxisTitle(group: SVGGElement, params: PositionedAxisTitleParams, theme: Theme,
  layout: Pick<Layout, 'left' | 'top' | 'width' | 'height'>, ticks: Padding,
  style: ReturnType<typeof resolveAxisTitle>, offset = params.titleOffset) {
  const { left, top, width, height } = layout
  const title = select(group).selectAll<SVGTextElement, string>('text.axis-title')
    .data([params.title]).join('text').attr('class', 'axis-title')
    .attr('font-size', theme.fontSize).attr('font-weight', 'bold')
    .attr('pointer-events', 'none').attr('dominant-baseline', 'auto')
    .attr('text-anchor', style.anchor).attr('fill', getColor(params.titleColorType, theme))
    .text(d => d)
  const node = title.node()!
  const box = node.getBBox()
  const { x, y } = placeAxisTitle(style, box, width, height, ticks, offset)
  title.attr('transform', `translate(${left + x},${top + y}) rotate(${style.rotate})`)
  return { node, box, x, y }
}

/** Return overflow in plot coordinates, including rotation and the legacy offset. */
export function renderAxisTitle(group: SVGGElement, params: PositionedAxisTitleParams, theme: Theme,
  layout: Pick<Layout, 'left' | 'top' | 'width' | 'height'>, ticks: Padding, side: AxisPosition,
  defaultPosition: Exclude<PositionedAxisTitleParams['titlePosition'], 'auto'> = 'center',
  offset = params.titleOffset): Padding {
  if (!params.title) {
    select(group).selectAll('text.axis-title').remove()
    return ticks
  }
  const style = resolveAxisTitle(params, side, defaultPosition)
  const { box, x, y } = drawAxisTitle(group, params, theme, layout, ticks, style, offset)
  const bounds = rotatedTitleBounds(box, style.rotate)
  return {
    top: Math.max(ticks.top, ceilOverflow(-y - bounds.top)),
    bottom: Math.max(ticks.bottom, ceilOverflow(y + bounds.bottom - layout.height)),
    left: Math.max(ticks.left, ceilOverflow(-x - bounds.left)),
    right: Math.max(ticks.right, ceilOverflow(x + bounds.right - layout.width))
  }
}
