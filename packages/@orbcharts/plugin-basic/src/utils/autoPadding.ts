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
  of
} from 'rxjs'
import type { PluginInfo } from '@orbcharts/core'
import type { Layout, Padding, PaddingParam } from '../types/PluginParams'
import { maxPadding, addPadding, isSamePadding, resolvePadding } from './requiredPadding'

let nextPaddingOwner = 0

// 圖表 Plugin 透過 updateShared() 公開、出現在 context.plugins$ 的 shared 內容（自動留白相關）
export interface AutoPaddingShared {
  // 此 Plugin 的軸等元素在各邊需要的留白；同名的多個 Plugin 取各邊最大值以對齊繪圖區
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
export function createAutoPadding ({ pluginName, padding$, size$, plugins$, updateShared, categoryLink$ = of(null), waitForInitialLegend = false, occupiedGap$ = of(0) }: {
  pluginName: string
  occupiedGap$?: Observable<number>
  waitForInitialLegend?: boolean
  padding$: Observable<PaddingParam | Padding>
  size$: Observable<{ width: number, height: number }>
  plugins$: Observable<readonly PluginInfo[]>
  updateShared: (patch: Record<string, unknown>) => void
  // 此 Plugin 所屬的共用類別軸群組（null 為不屬於任何群組）
  categoryLink$?: Observable<string | null>
}) {
  const destroy$ = new Subject<void>()

  // 各 layer 回報的留白（依 key 保存）
  const requiredPaddingMap$ = new BehaviorSubject<Record<string, Padding>>({})
  const measuredLayouts$ = new BehaviorSubject<Record<string, Layout>>({})
  const updateRequiredPadding = (key: string, padding: Padding | null, measuredLayout?: Layout) => {
    const current = requiredPaddingMap$.getValue()
    if (padding) {
      if (!current[key] || !isSamePadding(current[key], padding)) {
        requiredPaddingMap$.next({ ...current, [key]: padding })
      }
      if (measuredLayout && measuredLayouts$.value[key] !== measuredLayout) {
        measuredLayouts$.next({ ...measuredLayouts$.value, [key]: measuredLayout })
      }
    } else if (current[key]) {
      const { [key]: _, ...rest } = current
      requiredPaddingMap$.next(rest)
    }
  }

  // 此 Plugin 自己需要的留白
  const ownRequiredPadding$ = requiredPaddingMap$.pipe(
    debounceTime(0),
    map(paddingMap => maxPadding(Object.values(paddingMap))),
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

  // 同名 Plugin（含自己）與同一個 categoryLink 群組的 Plugin 公開的需求，取各邊最大值讓繪圖區對齊
  const alignedPlugins$ = combineLatest([sharedList$, categoryLink$]).pipe(
    map(([list, link]) => list.filter(d => d.name === pluginName || (link != null && d.shared.categoryLink === link))),
    shareReplay({ bufferSize: 1, refCount: true })
  )
  const sameNameRequiredPadding$ = alignedPlugins$.pipe(
    map(list => maxPadding(list.map(d => d.shared.requiredPadding).filter((p): p is Padding => !!p))),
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

  const autoPadding$: Observable<Padding> = combineLatest({
    padding: userPadding$,
    ownRequiredPadding: ownRequiredPadding$,
    sameNameRequiredPadding: sameNameRequiredPadding$,
    occupiedPadding: occupiedPadding$,
    gap: groupGap$
  }).pipe(
    debounceTime(0),
    map(data => {
      const requiredPadding = maxPadding([data.ownRequiredPadding, data.sameNameRequiredPadding])
      const outer = addPadding(data.occupiedPadding, requiredPadding)
      if (data.gap) {
        for (const side of ['left', 'right', 'top', 'bottom'] as const) {
          if (data.occupiedPadding[side] > 0) outer[side] += data.gap
        }
      }
      return maxPadding([data.padding, outer])
    }),
    distinctUntilChanged(isSamePadding),
    shareReplay(1)
  )

  // 座標軸繼續使用初步 layout，資料圖層只在首次繪製前等待可見軸的回報。
  function afterInitialAxes(layout$: Observable<Layout>, axes: Record<string, readonly string[]>) {
    const owner = ++nextPaddingOwner
    updateShared({ paddingOwner: owner })
    const ready$ = combineLatest([plugins$, requiredPaddingMap$, layout$, occupiedPadding$, measuredLayouts$]).pipe(
      filter(([plugins, requirements, layout, occupied, measured]) => {
        const self = plugins.find(plugin => plugin.shared?.paddingOwner === owner)
        return !!self && self.shownLayers.every(layer =>
          (axes[layer] ?? []).every(key => {
            const needed = requirements[key]
            if (!needed || (measured[key] && measured[key] !== layout)) return false
            const total = addPadding(occupied, needed)
            return layout.left >= total.left && layout.right >= total.right
              && layout.top >= total.top && layout.bottom >= total.bottom
          }))
      }),
      take(1),
      shareReplay({ bufferSize: 1, refCount: true })
    )
    return <T>(source$: Observable<T>) => ready$.pipe(switchMap(() => source$))
  }

  return {
    padding$: autoPadding$,
    ownRequiredPadding$,
    afterInitialAxes,
    updateRequiredPadding,
    destroy: () => destroy$.next()
  }
}
