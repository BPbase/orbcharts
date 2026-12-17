export type AxisRole = 'axis' | 'grid' | 'zero'
const priority = { zero: 3, axis: 2, grid: 1 }
export type Interval = [number, number]

// Root SVG coordinates, with the varying coordinate sorted in ascending order.
export interface AxisSegment {
  panel: string
  source: string
  role: AxisRole
  horizontal: boolean
  position: number
  start: number
  end: number
}

// Discard only transform round-off, not lines that happen to be close on screen.
export const coordinate = (value: number) => Math.round(value * 1e5) / 1e5

export function zeroPosition(scale: { (value: number): number, domain(): number[] }): number | undefined {
  const domain = scale.domain()
  if (Math.min(...domain) > 0 || Math.max(...domain) < 0) return
  const value = scale(0)
  return Number.isFinite(value) ? value : undefined
}

export function resolveLines<T extends AxisSegment>(segments: T[]): Map<T, Interval[]> {
  const occupied = new Map<string, Interval[]>()
  const result = new Map<T, Interval[]>()
  const order = [...segments].sort((a, b) => priority[b.role] - priority[a.role] ||
    a.source.localeCompare(b.source))
  for (const line of order) {
    const key = [line.panel, line.horizontal, coordinate(line.position)].join(':')
    const ranges = occupied.get(key) ?? []
    const start = coordinate(line.start), end = coordinate(line.end)
    let parts: Interval[] = start < end ? [[start, end]] : []
    for (const [from, to] of ranges) {
      const next: Interval[] = []
      for (const [a, b] of parts) {
        if (b <= from || a >= to) next.push([a, b])
        else {
          if (a < from) next.push([a, from])
          if (b > to) next.push([to, b])
        }
      }
      parts = next
      if (!parts.length) break
    }
    ranges.push(...parts)
    occupied.set(key, ranges)
    result.set(line, parts)
  }
  return result
}
