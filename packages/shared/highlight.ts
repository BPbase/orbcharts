interface HighlightDatum {
  id: string
  name: string
  series: string
  category: string
}

export function selectHighlight<D extends HighlightDatum>(
  rows: D[], mode: 'datum' | 'series' | 'category' | 'none',
  hover: Pick<HighlightDatum, 'id' | 'series' | 'category'> | null,
  fallback: string | null, direct: boolean
) {
  const key = mode === 'datum' ? 'id' : mode
  const value = key === 'none' ? null : hover ? hover[key] : fallback
  const selected = key === 'none' || value == null ? [] : rows.filter(d =>
    d[key] === value || (!hover && key === 'id' && d.name === value))
  const ids = new Set(selected.map(d => d.id))
  return { rows: selected, ids, directId: direct && hover && ids.has(hover.id) ? hover.id : null }
}

export function hasHighlightMember(members: readonly { id: string }[], ids: ReadonlySet<string>) {
  return members.some(d => ids.has(d.id))
}

export const POINT_RADIUS_INCREASE = 2
const LINE_WIDTH_INCREASE = 1
export const AREA_OPACITY_FACTOR = 1.35

// Lines and existing point strokes share the same visual increment.
export function highlightStrokeWidth(base: number, emphasis: number) {
  return base > 0 ? base + LINE_WIDTH_INCREASE * emphasis : 0
}

export function dimOpacity(base: number, limit: number) {
  return Math.min(base, limit)
}

interface HoverEvent {
  pluginName: string
  layerName: string
  datasetIndex?: number
  eventName: string
  target: Pick<HighlightDatum, 'id' | 'series' | 'category'> | null
}

// definePlotPlugin can suppress a foreign dataset's mouseover but still
// forward its moves. Only follow moves from an admitted source.
export function nextHighlightHover<E extends HoverEvent>(prev: E | null, event: E): E | null {
  if (event.eventName === 'mouseout') return null
  if (event.eventName === 'mouseover') return event
  if (event.eventName !== 'mousemove' || !prev || prev.datasetIndex !== event.datasetIndex ||
    prev.pluginName !== event.pluginName || prev.layerName !== event.layerName) return prev
  return event
}

export function sameHighlightHover(a: HoverEvent | null, b: HoverEvent | null) {
  return a?.datasetIndex === b?.datasetIndex && a?.pluginName === b?.pluginName &&
    a?.layerName === b?.layerName && a?.target?.id === b?.target?.id &&
    a?.target?.series === b?.target?.series && a?.target?.category === b?.target?.category
}

// FlowPlot and SetPlot historically resolve defaults by ID or series in
// every enabled mode. Keep that contract separate from selectHighlight.
export function selectFlowSetHighlight<D extends { id: string, series: string, category?: string }>(
  rows: D[], mode: 'none' | 'datum' | 'series' | 'category' | 'group',
  hover: HoverEvent | null, fallback: string | null
): D[] {
  if (mode === 'none') return []
  if (!hover) return fallback ? rows.filter(d => d.id === fallback || d.series === fallback) : []
  const target = hover.target
  if (!target) return []
  if (hover.pluginName === 'Legend' || mode === 'series') {
    return target.series ? rows.filter(d => d.series === target.series) : []
  }
  if (mode === 'category' && target.category !== undefined) {
    return rows.filter(d => d.category === target.category)
  }
  return target.id ? rows.filter(d => d.id === target.id) : []
}

// definePlotPlugin dims another dataset at the layer level. Suppress the
// local default selection until the pointer leaves that dataset.
export function plotHighlightStyles<S extends { highlightTarget: string }>(
  [{ styles, datasetIndex }, plugins]: [
    { styles: S, datasetIndex: number }, readonly { shared: Record<string, unknown> }[]
  ]
) {
  const hovered = plugins.find(p => typeof p.shared.hoveredDataset === 'number')?.shared.hoveredDataset
  return styles.highlightTarget === 'datum' && hovered != null && hovered !== datasetIndex
    ? { ...styles, highlightTarget: 'none' as const } : styles
}
