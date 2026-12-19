import { combineLatest, distinctUntilChanged, filter, map, type Observable, ReplaySubject, shareReplay } from 'rxjs'
import { createAutoPadding } from '../autoPadding'
import { layoutObservable } from '../observables'
import type { ModelDatumBase } from '@orbcharts/core'
import { DEFAULT_CONTAINER } from '../../const/sharedPluginParams'
import type { Container, Layout, Padding } from '../../types/PluginParams'
import { groupPanels, type PanelGroup, type PanelHeading, type ScatterPanelMode } from './grouping'
import { panelLayouts, panelHeaderHeight, panelDimensions } from './layout'

const PANEL_GAP = 8

// A title sits above the top axis. User padding and the legend apply at
// the outer edge only. Explicit gaps replace the automatic axis spacing.
export function cartesianPanels(groups: PanelGroup<ModelDatumBase[]>[], layout: Layout & { panelPadding?: Padding },
  container: Container, header: number) {
  const { panelPadding: axes } = layout
  const tracks = axes && groups.length ? {
    ...container,
    columnGap: container.columnGap === 'auto' ? axes.left + axes.right + PANEL_GAP : container.columnGap,
    rowGap: container.rowGap === 'auto' ? axes.top + axes.bottom + (header ? 2 * PANEL_GAP : PANEL_GAP) : container.rowGap + header
  } : DEFAULT_CONTAINER
  const cells = panelLayouts(layout, tracks, Math.max(1, groups.length))
  const slots = cells.map(cell => cell.transform)
  const { width, height } = cells[0].box
  const headings: PanelHeading[] = []
  if (axes && header && width && height) {
    groups.forEach(({ key, title, items }, index) => {
      const datum = items[0]?.[0]
      if (!datum || !title) return
      const { centerX, startY } = cells[index].box
      headings.push({
        key, title, datum, maxWidth: width, x: layout.left + centerX,
        y: layout.top + startY - axes.top + header / 2
      })
    })
  }
  // Drawing layers still address transforms by series; axes and headings
  // need only one slot per panel. Preserve the empty-data fallback.
  const positions = groups.flatMap((group, i) => group.items.map(() => slots[i]))
  return { slots, positions: positions.length ? positions : slots, size: { width, height }, headings }
}

// Group the selected dataset before applying legend or frame visibility.
// Cartesian plots measure axes against the same trial layout before drawing.
export function createCartesianPanels(options: Parameters<typeof createAutoPadding>[0] & {
  pluginParams$: Observable<{ separateBy: ScatterPanelMode, container: Container }>
  fontSizePx$: Observable<number>
} & (
  | { series$: Observable<(ModelDatumBase & { series: string })[][]> }
  | { groups$: Observable<PanelGroup<ModelDatumBase[]>[]> }
)) {
  const { pluginParams$, size$, fontSizePx$, plugins$ } = options
  const panelMode$ = pluginParams$.pipe(
    map(params => params.separateBy), distinctUntilChanged(), shareReplay(1)
  )
  // Keep the existing context observable for custom layers.
  const isSeriesSeprate$ = panelMode$.pipe(map(mode => mode === 'series'))
  const isSeparated$ = panelMode$.pipe(map(mode => mode !== 'none'), distinctUntilChanged())
  const groups$ = 'groups$' in options ? options.groups$ : combineLatest([options.series$, panelMode$]).pipe(
    map(([series, mode]) => groupPanels(series, mode, rows => rows[0]?.series ?? '')),
    shareReplay(1)
  )
  // createAutoPadding assigns the owner while subscribing to panelHeader$.
  const owner$ = new ReplaySubject<number>(1)
  const labelVisible$ = combineLatest([plugins$, owner$]).pipe(
    map(([plugins, owner]) => plugins.find(p => p.shared?.paddingOwner === owner)),
    filter(p => !!p),
    map(p => p.shownLayers.includes('PanelLabel')), distinctUntilChanged()
  )
  const container$ = pluginParams$.pipe(
    map(params => params.container),
    distinctUntilChanged((a, b) => a.columns === b.columns && a.rows === b.rows &&
      a.columnGap === b.columnGap && a.rowGap === b.rowGap)
  )
  const panelHeader$ = combineLatest([groups$, labelVisible$, fontSizePx$, size$, container$]).pipe(
    map(([groups, visible, font, size, container]) => visible && groups.some(g => g.title)
      ? panelHeaderHeight(font, size.height / panelDimensions(container, groups.length).rows) : 0),
    distinctUntilChanged(), shareReplay(1)
  )
  const autoPadding = createAutoPadding({
    ...options,
    waitForInitialLegend: true,
    panelHeader$,
    occupiedGap$: groups$.pipe(map(groups => groups.length > 1 ? PANEL_GAP : 0), distinctUntilChanged())
  })
  owner$.next(autoPadding.owner)
  owner$.complete()
  const padding$ = autoPadding.padding$

  const outerLayout$ = layoutObservable({ size$, padding$ })
  // An inner gutter can change without changing the outside margins. Give
  // that trial a new identity so each axis reports on the same panel sizes.
  const panelPadding$ = combineLatest([isSeparated$, autoPadding.panelRequiredPadding$]).pipe(
    map(([split, axes]) => split ? axes : undefined),
    distinctUntilChanged()
  )
  const layout$ = combineLatest([outerLayout$, panelPadding$]).pipe(
    map(([layout, panelPadding]) => ({ ...layout, panelPadding })),
    shareReplay(1)
  )

  const panels$ = combineLatest([groups$, layout$, panelHeader$, container$]).pipe(
    map(([groups, layout, header, container]) => cartesianPanels(groups, layout, container, header)),
    shareReplay(1)
  )
  const measurementPositions$ = panels$.pipe(map(panels => panels.positions))
  const containerSize$ = panels$.pipe(
    map(panels => panels.size),
    distinctUntilChanged((a, b) => a.width === b.width && a.height === b.height)
  )
  return { autoPadding, layout$, panels$, measurementPositions$, containerSize$, isSeriesSeprate$, isSeparated$ }
}
