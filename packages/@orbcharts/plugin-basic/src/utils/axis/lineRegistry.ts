import { coordinate, resolveLines } from './resolveLines'
import type { AxisRole, AxisSegment } from './resolveLines'

export interface LocalLine {
  path: SVGPathElement
  role: AxisRole
  styleKey: string
  horizontal: boolean
  position: number
  length: number
}

interface ProjectedLine extends AxisSegment {
  local: LocalLine
  origin: number
  factor: number
  paintPosition: number
}

interface Panel {
  group: SVGGElement
  width: number
  height: number
  lines: LocalLine[]
}

interface Registry {
  layers: Map<SVGGElement, Panel[]>
  pending: boolean
}

const registries = new WeakMap<SVGSVGElement, Registry>()
// A hidden Layer may already be detached from its SVG when cleanup runs.
const owners = new WeakMap<SVGGElement, Registry>()

// Only one matrix read per panel, including reflected/rotated and scaled panels.
// Paths stay inside their original Layer so the chart owns their lifecycle.
function project(source: string, panel: Panel, output: ProjectedLine[]) {
  const { group, width, height, lines } = panel
  if (!lines.length) return
  const matrix = group.getCTM()
  if (!matrix) return
  const { a, b, c, d, e, f } = matrix
  const x = e + a * width + c * height, y = f + b * width + d * height
  const panelKey = [Math.min(e, x), Math.min(f, y), Math.max(e, x), Math.max(f, y)].map(coordinate).join(',')
  for (const local of lines) {
    const dx = local.horizontal ? a : c
    const dy = local.horizontal ? b : d
    const horizontal = Math.abs(dx) > Math.abs(dy)
    const factor = horizontal ? dx : dy
    const origin = horizontal ? e : f
    const end = origin + factor * local.length
    const position = horizontal
      ? f + (local.horizontal ? d : b) * local.position
      : e + (local.horizontal ? c : a) * local.position
    const normal = horizontal ? (local.horizontal ? d : b) : (local.horizontal ? c : a)
    if (!normal || !factor || !Number.isFinite(position) || !Number.isFinite(end)) {
      local.path.removeAttribute('d')
      continue
    }
    // A 1px stroke centered on an integer covers two half pixels at 1x.
    // Snap only the paint coordinate, outwards at the top/left edge.
    const minimum = horizontal ? Math.min(f, y) : Math.min(e, x)
    const snapped = coordinate(position) === coordinate(minimum) ? Math.ceil(coordinate(position)) - 0.5
      : Math.floor(coordinate(position)) + 0.5
    const paintPosition = local.position + (window.devicePixelRatio > 1 ? 0 : (snapped - position) / normal)
    // Overlaid instances of the same Plugin can share a class name. Break
    // equal-priority ties by appearance so remount order cannot change color.
    output.push({ source: source + ':' + local.styleKey, local, role: local.role, panel: panelKey, factor, origin, position, paintPosition,
      horizontal, start: Math.min(origin, end), end: Math.max(origin, end) })
  }
}

function flush(registry: Registry) {
  registry.pending = false
  const candidates: ProjectedLine[] = []
  for (const [owner, panels] of registry.layers) {
    const source = owner.getAttribute('class') ?? ''
    for (const panel of panels) project(source, panel, candidates)
  }
  for (const [{ local, origin, factor, paintPosition }, parts] of resolveLines(candidates)) {
    const path = parts.map(([start, end]) => {
      const a = (start - origin) / factor, b = (end - origin) / factor
      return local.horizontal ? 'M' + a + ',' + paintPosition + 'H' + b : 'M' + paintPosition + ',' + a + 'V' + b
    }).join('')
    if (!path) local.path.removeAttribute('d')
    else if (local.path.getAttribute('d') !== path) local.path.setAttribute('d', path)
  }
}

// Batch all axes updated by the same D3 timer before the next paint.
export function updateAxisLines(owner: SVGGElement, panels: Panel[] | null) {
  const svg = owner.ownerSVGElement
  let registry = owners.get(owner) ?? (svg && registries.get(svg))
  if (!registry) {
    if (!panels || !svg) return
    registry = { layers: new Map(), pending: false }
    registries.set(svg, registry)
  }
  if (panels) {
    owners.set(owner, registry)
    registry.layers.set(owner, panels)
  } else {
    owners.delete(owner)
    registry.layers.delete(owner)
  }
  if (!registry.pending) {
    registry.pending = true
    queueMicrotask(() => flush(registry))
  }
}
