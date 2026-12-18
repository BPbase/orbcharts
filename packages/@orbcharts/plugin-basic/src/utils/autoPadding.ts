import {
  Observable,
  BehaviorSubject,
  Subject,
  combineLatest,
  map,
  debounceTime,
  distinctUntilChanged,
  shareReplay,
  takeUntil,
  filter,
  take,
  switchMap,
  skipWhile,
  finalize,
  of
} from 'rxjs'
import type { PluginInfo } from '@orbcharts/core'
import type { Layout, Padding, PaddingParam } from '../types/PluginParams'
import { ZERO_PADDING, maxPadding, addPadding, isSamePadding, resolvePadding } from './requiredPadding'

let nextPaddingOwner = 0

// 圖表 Plugin 透過 updateShared() 公開、出現在 context.plugins$ 的 shared 內容（自動留白相關）
export interface AutoPaddingShared {
  // 此 Plugin 的軸等元素在各邊需要的留白；同名的多個 Plugin 取各邊最大值以對齊繪圖區
  paddingOwner?: number
  requiredPadding?: Padding
  // 對齊群組在 Legend 等已佔用邊緣需要的額外間距
  occupiedGap?: number
  // 佔用圖表邊緣的空間（如 Legend）；所有圖表 Plugin 都會避開
  occupiedPadding?: Padding
  // 共用類別軸的群組（見 categoryLink.ts）；同一組的 Plugin 即使名稱不同也對齊繪圖區
  categoryLink?: string | null
}

/**
 * 圖表 Plugin 的自動留白
 * - layer（如軸）透過 updateRequiredPadding(key, padding) 回報需要的留白，傳入 null 撤回
 * - 彙整後透過 updateShared 公開 requiredPadding，讓同名 Plugin（以及同一個 categoryLink 群組的 Plugin）對齊
 * - 讀取所有 Plugin 公開的 occupiedPadding（如 Legend），軸排在其內側
 * - 使用者設定的 padding 可為百分比，依圖表尺寸換算
 * 實際留白 = max(使用者設定的 padding, 邊緣被佔用的空間 + 同名或同組 Plugin 的軸需求)
 *
 * 只公開「需求」而非最終 layout，避免多個 Plugin 互相觸發
 */
export function createAutoPadding ({ pluginName, padding$, size$, plugins$, updateShared, categoryLink$ = of(null), waitForInitialLegend = false, occupiedGap$ = of(0), panelHeader$ = of(0) }: {
  pluginName: string
  occupiedGap$?: Observable<number>
  /** Above the top axis, once per row. Not part of the outer legend padding. */
  panelHeader$?: Observable<number>
  waitForInitialLegend?: boolean
  padding$: Observable<PaddingParam | Padding>
  size$: Observable<{ width: number, height: number }>
  plugins$: Observable<readonly PluginInfo[]>
  updateShared: (patch: Record<string, unknown>) => void
  // 此 Plugin 所屬的共用類別軸群組（null 為不屬於任何群組）
  categoryLink$?: Observable<string | null>
}) {
  const destroy$ = new Subject<void>()
  const owner = ++nextPaddingOwner
  updateShared({ paddingOwner: owner })

  // 各 layer 回報的留白（依 key 保存）
  // Shared title bounds already include the panel's tick and header space.
  // Only local padding repeats in the gutters between panels.
  type Reports = Record<string, { padding: Padding, layout?: Layout, shared: Padding }>
  const requiredPaddingMap$ = new BehaviorSubject<Reports>({})
  const updateRequiredPadding = (key: string, padding: Padding | null, measuredLayout?: Layout, shared = ZERO_PADDING) => {
    const current = requiredPaddingMap$.getValue()
    if (padding) {
      const previous = current[key]
      if (!previous || !isSamePadding(previous.padding, padding) || !isSamePadding(previous.shared, shared) || previous.layout !== measuredLayout) {
        requiredPaddingMap$.next({ ...current, [key]: { padding, layout: measuredLayout, shared } })
      }
    } else if (current[key]) {
      const { [key]: _, ...rest } = current
      requiredPaddingMap$.next(rest)
    }
  }

  // 此 Plugin 自己需要的留白
  function ownPadding(reports: Reports, header: number) {
    const entries = Object.values(reports)
    const axes = maxPadding(entries.map(report => report.padding))
    const panel = { ...axes, top: axes.top + header }
    return { panel, outer: maxPadding([panel, ...entries.map(report => report.shared)]) }
  }

  const measured$ = combineLatest([requiredPaddingMap$, panelHeader$]).pipe(
    debounceTime(0),
    map(([reports, header]) => ownPadding(reports, header)),
    shareReplay({ bufferSize: 1, refCount: true })
  )
  const panelRequiredPadding$ = measured$.pipe(map(d => d.panel), distinctUntilChanged(isSamePadding))
  const ownRequiredPadding$ = measured$.pipe(
    map(d => d.outer),
    distinctUntilChanged(isSamePadding),
    shareReplay(1)
  )

  combineLatest([ownRequiredPadding$, occupiedGap$]).pipe(
    takeUntil(destroy$)
  ).subscribe(([requiredPadding, occupiedGap]) => {
    const shared: AutoPaddingShared = { requiredPadding, occupiedGap }
    updateShared({ ...shared })
  })

  const sharedList$ = plugins$.pipe(
    map(plugins => plugins.map(plugin => ({
      name: plugin.name,
      shared: (plugin.shared ?? {}) as AutoPaddingShared
    })))
  )

  // 對齊同名或共用類別軸的其他 Plugin。自己的需求直接取自量測，避免讀回上一輪的留白。
  const alignedPlugins$ = combineLatest([sharedList$, categoryLink$]).pipe(
    map(([list, link]) => list.filter(d => d.name === pluginName || (link != null && d.shared.categoryLink === link))),
    shareReplay({ bufferSize: 1, refCount: true })
  )
  const peerRequiredPadding$ = alignedPlugins$.pipe(
    map(list => maxPadding(list.flatMap(({ shared }) =>
      shared.paddingOwner !== owner && shared.requiredPadding ? [shared.requiredPadding] : []))),
    distinctUntilChanged(isSamePadding)
  )
  const groupGap$ = alignedPlugins$.pipe(
    map(list => list.reduce((gap, d) => Math.max(gap, d.shared.occupiedGap ?? 0), 0)),
    distinctUntilChanged()
  )

  // 所有 Plugin（如 Legend）佔用圖表邊緣的空間
  const occupiedPadding$ = plugins$.pipe(
    // plugins$ starts empty before the chart publishes its initial plugin list.
    skipWhile(list => waitForInitialLegend && (!list.length || list.some(plugin =>
      plugin.name === 'Legend' && plugin.shownLayers.includes('Legend') && !plugin.shared?.occupiedPadding
    ))),
    map(list => maxPadding(
      list
        .map(d => (d.shared as AutoPaddingShared)?.occupiedPadding)
        .filter((padding): padding is Padding => !!padding)
    )),
    distinctUntilChanged(isSamePadding)
  )

  // 使用者設定的留白（百分比依圖表尺寸換算）
  const userPadding$ = combineLatest({
    padding: padding$,
    size: size$
  }).pipe(
    map(({ padding, size }) => resolvePadding(padding, size)),
    distinctUntilChanged(isSamePadding)
  )

  function effectivePadding(user: Padding, own: Padding, aligned: Padding, occupied: Padding, gap: number) {
    const outer = addPadding(occupied, maxPadding([own, aligned]))
    if (gap) {
      for (const side of ['left', 'right', 'top', 'bottom'] as const) {
        if (occupied[side] > 0) outer[side] += gap
      }
    }
    return maxPadding([user, outer])
  }

  const autoPadding$: Observable<Padding> = combineLatest({
    padding: userPadding$,
    ownRequiredPadding: ownRequiredPadding$,
    peerRequiredPadding: peerRequiredPadding$,
    occupiedPadding: occupiedPadding$,
    gap: groupGap$
  }).pipe(
    debounceTime(0),
    map(d => effectivePadding(d.padding, d.ownRequiredPadding, d.peerRequiredPadding, d.occupiedPadding, d.gap)),
    distinctUntilChanged(isSamePadding),
    shareReplay(1)
  )

  // 座標軸繼續使用初步 layout，資料圖層只在首次繪製前等待可見軸的回報。
  function afterInitialAxes(
    layout$: Observable<Layout & { panelPadding?: Padding }>, axes: Record<string, readonly string[]>,
    layerGroups: ReadonlyArray<{ element: SVGElement }> = []
  ) {
    const ready$ = combineLatest([plugins$, requiredPaddingMap$, layout$, occupiedPadding$, userPadding$, peerRequiredPadding$, groupGap$, panelHeader$]).pipe(
      filter(([plugins, requirements, layout, occupied, user, peers, gap, header]) => {
        const self = plugins.find(plugin => plugin.shared?.paddingOwner === owner)
        if (!self || !layout.width || !layout.height) return false
        const measured = self.shownLayers.every(layer => (axes[layer] ?? []).every(key => {
          const report = requirements[key]
          return report && (!report.layout || report.layout === layout)
        }))
        if (!measured) return false

        // A smaller second measurement also changes the target. The chart's own
        // published padding may still describe the previous pass through updateShared.
        const own = ownPadding(requirements, header)
        // Inner panel gaps depend on the plot's own axes, even when the
        // external padding is already covered by the user or a peer plot.
        if (layout.panelPadding && !isSamePadding(own.panel, layout.panelPadding)) return false
        return isSamePadding(layout, effectivePadding(user, own.outer, peers, occupied, gap))
      }),
      take(1),
      shareReplay({ bufferSize: 1, refCount: true })
    )
    // Hidden SVG groups retain their geometry, so axes can measure the actual
    // labels before the first visible frame, including for Canvas-backed plots.
    if (layerGroups.length) {
      const visibility = layerGroups.map(({ element }) => element.style.visibility)
      layerGroups.forEach(({ element }) => { element.style.visibility = 'hidden' })
      ready$.pipe(takeUntil(destroy$), finalize(() => {
        layerGroups.forEach(({ element }, i) => { element.style.visibility = visibility[i] })
      })).subscribe()
    }
    return <T>(source$: Observable<T>) => ready$.pipe(switchMap(() => source$))
  }

  return {
    owner,
    padding$: autoPadding$,
    panelRequiredPadding$,
    afterInitialAxes,
    updateRequiredPadding,
    destroy: () => destroy$.next()
  }
}
