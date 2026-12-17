import { easeLinear, scaleLinear, select } from 'd3'
import type { ScaleLinear } from 'd3'
import type { Theme } from '@orbcharts/core'
import type { ResolvedAxisStyle, ResolvedNumericAxisStyle } from '../../types/AxisParams'
import { getColor } from '../orbchartsUtils'
import { updateAxisLines, type LocalLine } from './lineRegistry'
import { zeroPosition } from './resolveLines'

type Style = ResolvedAxisStyle | ResolvedNumericAxisStyle
interface LineDatum {
  key: string
  role: LocalLine['role']
  color: string
  dash: string
  position: number
  tick?: SVGGElement
}

// Most axes have a local transform pointing into the plot. A native D3
// bottom axis draws towards negative y, with short ticks extending down.
export function renderAxisLines(owner: SVGGElement, groups: SVGGElement[], options: {
  style: Style | Style[], theme: Theme, horizontal: boolean, width: number, height: number,
  bottom?: boolean, scale: ScaleLinear<number, number>, duration: number, tickScale: number
}) {
  const { theme, horizontal, width, height, scale, duration } = options
  const depth = horizontal ? (options.bottom ? -height : height) : width
  const panels = groups.map((group, index) => {
    const style = Array.isArray(options.style) ? options.style[index] ?? options.style[0] : options.style
    const zero = 'zeroLineVisible' in style && style.zeroLineVisible ? zeroPosition(scale) : undefined
    const axis = select(group)
    const data: LineDatum[] = []
    const ticks = axis.selectAll<SVGGElement, number>('g.tick')
    ticks.selectAll('line').attr('display', 'none')
    axis.selectAll('path.domain').attr('display', 'none')
    ticks.selectAll('text').attr('display', style.tickTextVisible ? null : 'none')
    const length = options.tickScale > 0 ? style.tickSize / options.tickScale : 0
    ticks.selectAll<SVGPathElement, number>('path.tick-mark')
      .data(value => style.tickVisible ? [value] : []).join('path')
      .attr('class', 'tick-mark').attr('pointer-events', 'none')
      .attr('d', 'M0,0' + (horizontal ? 'V' : 'H') + (options.bottom ? length : -length))
      .attr('vector-effect', 'non-scaling-stroke').attr('stroke', getColor(style.tickColorType, theme))
      .attr('stroke-dasharray', style.tickDashArray)

    if (style.axisLineVisible && style.axisLineColorType !== 'none') {
      data.push({ key: 'axis', role: 'axis', position: 0, color: getColor(style.axisLineColorType, theme), dash: 'none' })
    }
    if (zero !== undefined && 'zeroLineColorType' in style && style.zeroLineColorType !== 'none') {
      data.push({ key: 'zero', role: 'zero', position: zero, color: getColor(style.zeroLineColorType, theme), dash: 'none' })
    }
    if (style.gridLineVisible && style.gridLineColorType !== 'none') {
      const color = getColor(style.gridLineColorType, theme)
      ticks.each(function(value) {
        if (value === 0 && data.some(line => line.role === 'zero')) return
        data.push({ key: 'grid-' + value, role: 'grid', position: scale(value), tick: this,
          color, dash: style.gridLineDashArray })
      })
    }

    const lines: LocalLine[] = []
    const paths = axis.selectAll<SVGPathElement, LineDatum>('path.axis-segment')
      .data(data, d => d.key).join('path')
      .attr('class', d => 'axis-segment ' + d.role + '-line')
      .attr('vector-effect', 'non-scaling-stroke').attr('pointer-events', 'none')
      .attr('stroke', d => d.color).attr('stroke-dasharray', d => d.dash)
      .attr('shape-rendering', 'crispEdges')
    paths.each(function(d) {
      const along = d.role === 'axis'
      lines.push({ path: this, role: d.role, styleKey: d.color + ':' + d.dash,
        position: d.position, horizontal: along ? horizontal : !horizontal,
        length: along ? (horizontal ? width : height) : depth })
    })
    return { group, width, height: options.bottom ? -height : height, lines, data }
  })

  const submit = () => updateAxisLines(owner, panels)
  const clock = select(owner).interrupt('axis-lines')
  if (duration > 0) {
    const prior = panels.map(panel => panel.lines.map(line =>
      Number(line.path.getAttribute('data-position') ?? line.position)))
    const frame = (t: number) => {
      panels.forEach(({ lines, data }, panelIndex) => {
        lines.forEach((line, i) => {
          const { tick, position } = data[i]
          if (tick) {
            const list = tick.transform.baseVal
            const matrix = list.numberOfItems ? list.getItem(0).matrix : undefined
            line.position = matrix ? (horizontal ? matrix.e : matrix.f) : 0
            const visible = tick.parentNode && line.position >= 0 && line.position <= (horizontal ? width : height)
            line.path.setAttribute('opacity', visible ? tick.getAttribute('opacity') ?? '1' : '0')
            line.length = visible ? depth : 0
          } else if (line.role === 'zero') {
            line.position = prior[panelIndex][i] * (1 - t) + position * t
            line.path.setAttribute('data-position', String(line.position))
          }
        })
      })
      submit()
    }
    frame(0)
    clock.transition('axis-lines').duration(duration).ease(easeLinear).tween('lines', () => frame)
      .on('end', () => {
        // D3 removes exiting ticks at the end of its transition. Drop their
        // sibling paths and references even if there is no subsequent render.
        for (const panel of panels) {
          panel.lines = panel.lines.filter((line, i) => {
            const tick = panel.data[i].tick
            if (!tick || tick.parentNode) return true
            line.path.remove()
            return false
          })
        }
        submit()
      })
  } else {
    for (const { lines } of panels) for (const line of lines) {
      line.path.removeAttribute('opacity')
      if (line.role === 'zero') line.path.setAttribute('data-position', String(line.position))
    }
    submit()
  }
}

export function clearAxisLines(owner: SVGGElement) {
  select(owner).interrupt('axis-lines')
  updateAxisLines(owner, null)
}

// Timeline and matrix layout already provide local pixel positions. Keep the
// same sampled positions for marks and grids even when the text is hidden.
export function renderPositionedTicks(group: SVGGElement, positions: number[], options: {
  style: ResolvedAxisStyle, theme: Theme, horizontal: boolean, width: number, height: number
}) {
  select(group).selectAll<SVGGElement, number>('g.tick').data(positions).join('g')
    .attr('class', 'tick')
    .attr('transform', p => options.horizontal ? `translate(${p},0)` : `translate(0,${p})`)
  renderAxisLines(group, [group], {
    ...options, bottom: options.horizontal, scale: scaleLinear(), duration: 0, tickScale: 1
  })
}
