import { select } from 'd3'
import type { ContainerPosition } from '../../types/PluginParams'
import type { ComputedDatumSeries } from '../../types/ComputedData'
import type { PartitionPlotAllLayerParams, PartitionPlotPluginParams } from './types'
import { makeD3Arc } from '../../utils/d3Utils'
import { indicatorGeometry } from './indicatorGeometry'
import { makePieData } from './utils'

/** Measure final geometry in an invisible SVG group before publishing any panel positions. */
export function centerPanel(box: ContainerPosition, offset: PartitionPlotPluginParams['centerOffset'],
  layers: Partial<PartitionPlotAllLayerParams>, data: ComputedDatumSeries[], svg: SVGElement, font: number) {
  let dx = 0, dy = 0
  if (offset !== 'auto') {
    dx = offset[0]
    dy = offset[1]
  } else {
    const pie = layers.Pie
    if (!pie || !data.length || Math.abs(pie.endAngle - pie.startAngle) >= 2 * Math.PI) return box
    const axisWidth = Math.min(box.width, box.height)
    const group = select(svg).append('g').attr('visibility', 'hidden').attr('pointer-events', 'none')
    try {
      const arc = makeD3Arc({ ...pie, axisWidth })
      for (const slice of makePieData({ data, ...pie })) {
        group.append('path').attr('d', arc({ ...slice, innerRadius: pie.innerRadius, outerRadius: pie.outerRadius }))
      }
      const label = layers.PieLabel
      if (label) {
        for (const slice of makePieData({ data, ...label })) {
          const angle = (slice.startAngle + slice.endAngle) / 2
          const radius = axisWidth * label.outerRadius * label.labelCentroidFactor / 4
          const x = radius * Math.sin(angle), y = -radius * Math.cos(angle)
          const lines = label.labelFn(slice.data).split('\n')
          lines.forEach((line, i) => {
            group.append('text').attr('x', x).attr('y', y + (y <= 0 ? i + 1 - lines.length : i) * font)
              .attr('text-anchor', x >= 0 ? 'start' : 'end').attr('dominant-baseline', y > 0 ? 'hanging' : 'auto')
              .attr('font-size', font).attr('font-weight', 'bold').text(line)
          })
        }
      }
      const center = layers.PieEventText
      if (center) {
        const content = center.renderFn({ eventName: 'mousemove', pluginName: 'PartitionPlot', layerName: 'PieEventText', target: null })
        for (const [i, line] of (Array.isArray(content) ? content : content ? [content] : []).entries()) {
          const text = group.append('text').text(line)
          for (const [key, value] of Object.entries(center.textAttrs[i] ?? {})) text.attr(key, value)
          for (const [key, value] of Object.entries(center.textStyles[i] ?? {})) text.style(key, value)
        }
      }
      const indicator = layers.Indicator
      if (indicator) {
        const geometry = indicatorGeometry(data, indicator, box)
        if (geometry) group.append('path').attr('d', geometry.path).attr('transform', 'rotate(' + geometry.angle + ')')
      }
      const bounds = group.node()!.getBBox()
      dx = -bounds.x - bounds.width / 2
      dy = -bounds.y - bounds.height / 2
    } finally {
      group.remove()
    }
  }
  return { ...box, centerX: box.centerX + dx, centerY: box.centerY + dy, startX: box.startX + dx, startY: box.startY + dy }
}
