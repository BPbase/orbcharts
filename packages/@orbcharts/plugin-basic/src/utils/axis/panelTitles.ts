import { select } from 'd3'
import type { Theme } from '@orbcharts/core'
import type { AxisPosition, ContainerPositionScaled, ContainerSize } from '../../types'
import { drawAxisTitle, type PositionedAxisTitleParams } from '../axisTitle'
import { measureOverflowPadding } from '../requiredPadding'
import { farTitlePosition, resolveAxisTitle } from './titleLayout'

interface Panel {
  ticks: SVGGElement
  group: SVGGElement
  width: number
  height: number
}

interface Axis {
  size: ContainerSize
  panels: Panel[]
  side: AxisPosition
  style: ReturnType<typeof resolveAxisTitle>
  params: PositionedAxisTitleParams
  offset: [number, number]
  theme: Theme
  remeasure: (duration: number) => void
}

// A title at either end of a vertical axis must also clear any horizontal axis at that edge.
// Key by root SVG so overlaid plots share the same corner, but other charts do not.
const axes = new WeakMap<SVGSVGElement, Set<Axis>>()

export function createPanelTitles(owner: SVGGElement, className: string, remeasure: Axis['remeasure']) {
  let axis: Axis | undefined
  let registry: Set<Axis> | undefined

  function notifyVertical(duration: number, previousSide?: AxisPosition) {
    registry?.forEach(other => {
      if (other !== axis && other.params.title && (other.side === 'left' || other.side === 'right')) {
        const { position } = other.style
        if (position === 'center') return
        const edge = position === 'start' ? 'top' : 'bottom'
        if (edge === previousSide || edge === axis?.side) other.remeasure(duration)
      }
    })
  }

  function update(params: PositionedAxisTitleParams, theme: Theme, side: AxisPosition, partner: AxisPosition,
    offset: [number, number], ticks: SVGGElement[], positions: ContainerPositionScaled[],
    size: ContainerSize, duration: number, scaled = true) {
    const svg = owner.ownerSVGElement
    if (!svg) return
    if (!registry) {
      registry = axes.get(svg) ?? new Set<Axis>()
      axes.set(svg, registry)
    }
    const panels: Panel[] = []
    // Siblings of the transformed axes keep titles in screen pixels on reflected
    // or faceted plots. No extra scale or inverse rotation on the text itself.
    select(owner).selectAll<SVGGElement, SVGGElement>('g.' + className)
      .data(ticks).join('g').attr('class', className).attr('pointer-events', 'none')
      .each(function(tickGroup, i) {
        const { translate, scale } = positions[i] ?? positions[0]
        this.setAttribute('transform', 'translate(' + translate.join(',') + ')')
        panels.push({ group: this, ticks: tickGroup, width: scaled ? size.width * scale[0] : size.width, height: scaled ? size.height * scale[1] : size.height })
        if (!params.title) select(this).selectAll('text').remove()
      })
    const previousSide = axis?.side
    if (axis) registry.delete(axis)
    const style = resolveAxisTitle(params, side, farTitlePosition(partner))
    axis = { panels, params, theme, side, style, offset, remeasure, size }
    registry.add(axis)
    if (side === 'top' || side === 'bottom' || previousSide === 'top' || previousSide === 'bottom') {
      notifyVertical(duration, previousSide)
    }
  }

  // Run in the existing measurement frame, after tick tspans and panel transforms
  // have settled, before reporting this layout's overflow to autoPadding.
  function measure() {
    if (!axis?.params.title) return
    const { style } = axis
    for (const panel of axis.panels) {
      const elements: Element[] = [...panel.ticks.querySelectorAll('.tick text, .tick-mark')]
      if (!style.horizontal && style.position !== 'center') {
        const edge = style.position === 'start' ? 'top' : 'bottom'
        const origin = panel.group.getCTM()
        registry?.forEach(other => {
          if (other.side !== edge || !origin) return
          for (const peer of other.panels) {
            const matrix = peer.group.getCTM()
            if (!matrix || matrix.e !== origin.e || matrix.f !== origin.f ||
                peer.width !== panel.width || peer.height !== panel.height) continue
            const ticks = [...peer.ticks.querySelectorAll('.tick text, .tick-mark')]
            elements.push(...ticks)
            // Place the horizontal title first, even if its layer was added last.
            if (other.params.title) elements.push(drawTitle(other, peer, ticks))
          }
        })
      }
      drawTitle(axis, panel, elements)
    }
  }

  function destroy() {
    if (!axis) return
    registry?.delete(axis)
    if (axis.side === 'top' || axis.side === 'bottom') notifyVertical(0)
  }

  // A sibling's tick update can request measurement before this layer has
  // rendered the new layout. Never publish its old title as the new first frame.
  function matches(layout?: ContainerSize) {
    return !axis?.params.title || !layout || (axis.size.width === layout.width && axis.size.height === layout.height)
  }

  return { update, measure, matches, destroy }
}

function drawTitle(axis: Axis, panel: Panel, elements: Element[]) {
  const { group, width, height } = panel
  const { params, theme, style, offset } = axis
  const padding = measureOverflowPadding(group, elements, width, height)
  return drawAxisTitle(group, params, theme, { left: 0, top: 0, width, height }, padding, style, offset).node
}
