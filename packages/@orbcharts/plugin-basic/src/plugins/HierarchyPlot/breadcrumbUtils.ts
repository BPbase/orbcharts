import * as d3 from 'd3'
import type { Theme } from '@orbcharts/core'
import { getColor } from '../../utils/orbchartsUtils'
import type { BreadcrumbItem } from './hierarchyLayout'

/**
 * 麵包屑導覽列的 SVG / Canvas 共用繪製與命中判斷工具（供 Treemap drilldown 與 CirclePack zoomable 共用）
 */

export function getCanvasFont (canvas: HTMLCanvasElement, fontSizePx: number, weight: string = 'normal'): string {
  const style = getComputedStyle(canvas)
  return `${style.fontStyle || 'normal'} ${weight} ${fontSizePx}px ${style.fontFamily || 'sans-serif'}`
}

export function hitTestBreadcrumb (items: BreadcrumbItem[], x: number, y: number): BreadcrumbItem | null {
  for (const item of items) {
    if (item.isCurrent) continue
    if (x >= item.x && x <= item.x + item.width && y >= item.y && y <= item.y + item.height) {
      return item
    }
  }
  return null
}

export function renderBreadcrumbSvg ({
  selection,
  className,
  items,
  theme,
  fontSizePx,
  onSelect
}: {
  selection: d3.Selection<any, any, any, any>
  className: string
  items: BreadcrumbItem[]
  theme: Theme
  fontSizePx: number
  onSelect: (item: BreadcrumbItem) => void
}) {
  const primaryColor = getColor('primary', theme)
  const bgColor = getColor('background', theme)

  const g = selection
    .selectAll<SVGGElement, number>(`g.${className}`)
    .data(items.length ? [0] : [])
    .join('g')
    .attr('class', className)

  if (!items.length) return

  // 分隔符
  g.selectAll<SVGTextElement, BreadcrumbItem>('text.breadcrumb-sep')
    .data(items.filter(item => item.separatorX !== null), d => d.id)
    .join('text')
    .attr('class', 'breadcrumb-sep')
    .attr('x', d => d.separatorX!)
    .attr('y', d => d.y + d.height / 2)
    .attr('dominant-baseline', 'central')
    .attr('text-anchor', 'start')
    .attr('font-size', fontSizePx * 0.9)
    .attr('fill', primaryColor)
    .attr('opacity', 0.45)
    .style('pointer-events', 'none')
    .text('/')

  // 麵包屑項目
  const itemG = g.selectAll<SVGGElement, BreadcrumbItem>('g.breadcrumb-item')
    .data(items, d => d.id)
    .join('g')
    .attr('class', 'breadcrumb-item')
    .style('cursor', d => d.isCurrent ? 'default' : 'pointer')
    .on('click', (event, d) => {
      if (d.isCurrent) return
      event.stopPropagation()
      onSelect(d)
    })

  itemG.selectAll<SVGRectElement, BreadcrumbItem>('rect')
    .data(d => [d])
    .join('rect')
    .attr('x', d => d.x)
    .attr('y', d => d.y)
    .attr('width', d => d.width)
    .attr('height', d => d.height)
    .attr('rx', 4)
    .attr('ry', 4)
    .attr('fill', d => d.isCurrent ? bgColor : primaryColor)
    .attr('fill-opacity', d => d.isCurrent ? 0 : 0.08)

  itemG.selectAll<SVGTextElement, BreadcrumbItem>('text')
    .data(d => [d])
    .join('text')
    .attr('x', d => d.x + 6)
    .attr('y', d => d.y + d.height / 2)
    .attr('dominant-baseline', 'central')
    .attr('text-anchor', 'start')
    .attr('font-size', fontSizePx * 0.9)
    .attr('font-weight', d => d.isCurrent ? '600' : '400')
    .attr('fill', primaryColor)
    .attr('fill-opacity', d => d.isCurrent ? 1 : 0.72)
    .text(d => d.name)
}

export function drawBreadcrumbCanvas ({
  ctx,
  canvas,
  items,
  theme,
  fontSizePx
}: {
  ctx: CanvasRenderingContext2D
  canvas: HTMLCanvasElement
  items: BreadcrumbItem[]
  theme: Theme
  fontSizePx: number
}) {
  if (!items.length) return
  const primaryColor = getColor('primary', theme)
  const crumbFontSize = fontSizePx * 0.9
  const regularFont = getCanvasFont(canvas, crumbFontSize, '400')
  const boldFont = getCanvasFont(canvas, crumbFontSize, '600')

  ctx.save()
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fontKerning = 'normal'

  for (const item of items) {
    if (item.separatorX !== null) {
      ctx.save()
      ctx.font = regularFont
      ctx.fillStyle = primaryColor
      ctx.globalAlpha = 0.45
      ctx.fillText('/', item.separatorX, item.y + item.height / 2)
      ctx.restore()
    }

    if (!item.isCurrent) {
      ctx.save()
      ctx.fillStyle = primaryColor
      ctx.globalAlpha = 0.08
      ctx.beginPath()
      if (typeof (ctx as any).roundRect === 'function') {
        ;(ctx as any).roundRect(item.x, item.y, item.width, item.height, 4)
      } else {
        ctx.rect(item.x, item.y, item.width, item.height)
      }
      ctx.fill()
      ctx.restore()
    }

    ctx.save()
    ctx.font = item.isCurrent ? boldFont : regularFont
    ctx.fillStyle = primaryColor
    ctx.globalAlpha = item.isCurrent ? 1 : 0.72
    ctx.fillText(item.name, item.x + 6, item.y + item.height / 2)
    ctx.restore()
  }

  ctx.restore()
}
