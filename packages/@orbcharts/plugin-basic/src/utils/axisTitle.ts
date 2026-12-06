import { select } from 'd3'
import type { ColorType, Theme, ValidatorRule } from '@orbcharts/core'
import type { Layout, Padding } from '../types/PluginParams'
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

export const axisTitleRules: ValidatorRule<AxisTitleParams> = {
  title: { toBeTypes: ['string'] },
  titleOffset: { toBe: '[x, y]', test: v => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite) },
  titleColorType: { toBeOption: 'ColorType' }
}

/** Place the title beyond the ticks and include its measured bounds in the layer's padding. */
export function renderAxisTitle(group: SVGGElement, params: AxisTitleParams, theme: Theme,
  layout: Pick<Layout, 'left' | 'top' | 'width' | 'height'>, ticks: Padding, side: 'bottom' | 'top' | 'left'): Padding {
  const title = select(group).selectAll<SVGTextElement, string>('text.axis-title')
    .data(params.title ? [params.title] : []).join('text').attr('class', 'axis-title')
  if (!params.title) return ticks
  const { left, top, width, height } = layout
  const bottom = side === 'bottom'
  title.attr('font-size', theme.fontSize).attr('font-weight', 'bold')
    .attr('fill', getColor(params.titleColorType, theme)).attr('pointer-events', 'none')
    .attr('text-anchor', side === 'left' ? 'start' : 'middle')
    .attr('dominant-baseline', bottom ? 'hanging' : 'auto')
    .attr('x', left + (side === 'left' ? 0 : width / 2) + params.titleOffset[0])
    .attr('y', top + (bottom ? height + ticks.bottom + 4 : -ticks.top - 4) + params.titleOffset[1])
    .text(d => d)
  const box = title.node()!.getBBox()
  return {
    top: Math.max(ticks.top, Math.ceil(top - box.y)),
    bottom: Math.max(ticks.bottom, Math.ceil(box.y + box.height - top - height)),
    left: Math.max(ticks.left, Math.ceil(left - box.x)),
    right: Math.max(ticks.right, Math.ceil(box.x + box.width - left - width))
  }
}
