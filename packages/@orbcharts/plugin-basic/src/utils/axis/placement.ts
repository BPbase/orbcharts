import type { PluginInfo } from '@orbcharts/core'
import { distinctUntilChanged, filter, map, type Observable, shareReplay } from 'rxjs'
import type { AxisDirection, ContainerPositionScaled } from '../../types/PluginParams'
import type { PlotArea } from '../categoryLink'
import { coordinate } from './resolveLines'

export function isDirectionHorizontal (direction: AxisDirection): boolean {
  return direction === 'left-right' || direction === 'right-left'
}

const VALUE_AXIS_LAYER_NAMES = ['ValueAxis', 'StackedValueAxis'] as const
type ValueAxisName = typeof VALUE_AXIS_LAYER_NAMES[number] | 'RangeValueAxis' | 'DistributionValueAxis' | 'RacingValueAxis' | 'RacingY' | 'xAxis' | 'yAxis'

export interface ValueAxisPlacement {
  opposite: boolean
  roles: ('primary' | 'secondary')[]
}

// Each plot already publishes its layout. Split plots also publish their
// container transforms, so partially matching sets of panels work independently.
function valueAxisPanels(plugin: PluginInfo) {
  const area = plugin.shared.plotArea as PlotArea | undefined
  if (!area) return []
  const positions = plugin.shared.gridAxisPositions as ContainerPositionScaled[] | undefined
  const key = (x: number, y: number, w: number, h: number) =>
    [area.x + x, area.y + y, area.width * w, area.height * h].map(coordinate).join(',')
  return positions?.map(({ translate: [x, y], scale: [w, h] }) => key(x, y, w, h)) ?? [key(0, 0, 1, 1)]
}

// GridPlot owns its automatic side selection. Other plots participate in
// grid sharing without changing where GridPlot puts an axis.
function oppositeDatasetIndex(plugins: readonly PluginInfo[]): number | undefined {
  const plots = plugins.filter(plot => plot.name === 'GridPlot'
    && VALUE_AXIS_LAYER_NAMES.some(axis => plot.shownLayers.includes(axis)))
  const indexes = plots.map(plot => plot.params.datasetIndex ?? 0)
  const min = Math.min(...indexes), max = Math.max(...indexes)
  return max > min ? max : undefined
}

function gridOpposite(plot: PluginInfo, axis: typeof VALUE_AXIS_LAYER_NAMES[number], oppositeIndex: number | undefined) {
  const side: boolean | 'auto' = plot.params[axis].opposite
  return side === 'auto' ? (plot.params.datasetIndex ?? 0) === oppositeIndex : side
}

// Pair within one GridPlot. If both sides are present (or neither is), use
// the normal side regardless of which layer currently supplies grid lines.
export function categoryPartnerOpposite(plugins: readonly PluginInfo[], owner: number): boolean {
  const plot = plugins.find(p => p.name === 'GridPlot' && p.shared.gridScaleOwner === owner)
  if (!plot) return false
  const visible = VALUE_AXIS_LAYER_NAMES.filter(axis => plot.shownLayers.includes(axis))
  const oppositeIndex = oppositeDatasetIndex(plugins)
  return visible.length > 0 && visible.every(axis => gridOpposite(plot, axis, oppositeIndex))
}

export function valueAxisPlacement(plugins: readonly PluginInfo[], owner: number, name: ValueAxisName): ValueAxisPlacement | undefined {
  const oppositeIndex = oppositeDatasetIndex(plugins)
  const axes: { owner: number, axis: ValueAxisName, dataset: number, horizontal: boolean, panels: string[], opposite: boolean }[] = []
  for (const plot of plugins) {
    const id = plot.name === 'GridPlot' ? plot.shared.gridScaleOwner : plot.shared.paddingOwner
    if (typeof id !== 'number') continue
    const dataset = plot.params.datasetIndex ?? 0
    const panels = valueAxisPanels(plot)
    if (!panels.length) continue
    if (plot.name === 'GridPlot') {
      const horizontal = isDirectionHorizontal(plot.params.direction)
      for (const axis of VALUE_AXIS_LAYER_NAMES) {
        if (!plot.shownLayers.includes(axis)) continue
        const opposite = gridOpposite(plot, axis, oppositeIndex)
        axes.push({ owner: id, axis, dataset, horizontal, panels, opposite })
      }
    } else if (plot.name === 'RangePlot' && plot.shownLayers.includes('ValueAxis')) {
      axes.push({ owner: id, axis: 'RangeValueAxis', dataset, panels,
        horizontal: false, opposite: plot.params.valueAxisPosition === 'right' })
    } else if (plot.name === 'DistributionPlot' && plot.shownLayers.includes('ValueAxis')) {
      axes.push({ owner: id, axis: 'DistributionValueAxis', dataset, panels, horizontal: true, opposite: false })
    } else if (plot.name === 'RacingPlot') {
      if (plot.shownLayers.includes('ValueAxis')) {
        axes.push({ owner: id, axis: 'RacingValueAxis', dataset, panels,
          horizontal: true, opposite: plot.params.ValueAxis.placement === 'top' })
      }
      if (plot.shownLayers.includes('RacingAxes')) {
        axes.push({ owner: id, axis: 'RacingY', dataset, panels, horizontal: false, opposite: false })
      }
    } else if (plot.shownLayers.includes('XYAxes')) {
      for (const axis of ['xAxis', 'yAxis'] as const) {
        axes.push({ owner: id, axis, dataset, panels, horizontal: axis === 'xAxis', opposite: false })
      }
    }
  }
  // Stable sort preserves plugin order, then ValueAxis before StackedValueAxis.
  axes.sort((a, b) => Number(a.opposite) - Number(b.opposite) || a.dataset - b.dataset)
  const index = axes.findIndex(axis => axis.owner === owner && axis.axis === name)
  const self = axes[index]
  if (!self) return
  const occupied = new Set(axes.slice(0, index)
    .filter(axis => axis.horizontal === self.horizontal)
    .flatMap(axis => axis.panels))
  return {
    opposite: self.opposite,
    roles: self.panels.map(panel => occupied.has(panel) ? 'secondary' : 'primary')
  }
}

export function axisPlacementObservable(plugins$: Observable<readonly PluginInfo[]>, owner: number, name: ValueAxisName) {
  return plugins$.pipe(
    map(plugins => valueAxisPlacement(plugins, owner, name)),
    filter(placement => placement !== undefined),
    distinctUntilChanged((a, b) => a.opposite === b.opposite && a.roles.length === b.roles.length
      && a.roles.every((role, i) => role === b.roles[i])),
    shareReplay({ bufferSize: 1, refCount: true })
  )
}
