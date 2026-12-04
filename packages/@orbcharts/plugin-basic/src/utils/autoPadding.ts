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
  of
} from 'rxjs'
import type { PluginInfo } from '@orbcharts/core'
import type { Padding, PaddingParam } from '../types/PluginParams'
import { maxPadding, addPadding, isSamePadding, resolvePadding } from './requiredPadding'

// 圖表 Plugin 透過 updateShared() 公開、出現在 context.plugins$ 的 shared 內容（自動留白相關）
export interface AutoPaddingShared {
  // 此 Plugin 的軸等元素在各邊需要的留白；同名的多個 Plugin 取各邊最大值以對齊繪圖區
  requiredPadding?: Padding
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
export function createAutoPadding ({ pluginName, padding$, size$, plugins$, updateShared, categoryLink$ = of(null) }: {
  pluginName: string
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
  const updateRequiredPadding = (key: string, padding: Padding | null) => {
    const current = requiredPaddingMap$.getValue()
    if (padding) {
      if (current[key] && isSamePadding(current[key], padding)) {
        return
      }
      requiredPaddingMap$.next({ ...current, [key]: padding })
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

  ownRequiredPadding$.pipe(
    takeUntil(destroy$)
  ).subscribe(requiredPadding => {
    const shared: AutoPaddingShared = { requiredPadding }
    updateShared({ ...shared })
  })

  const sharedList$ = plugins$.pipe(
    map(plugins => plugins.map(plugin => ({
      name: plugin.name,
      shared: (plugin.shared ?? {}) as AutoPaddingShared
    })))
  )

  // 同名 Plugin（含自己）與同一個 categoryLink 群組的 Plugin 公開的需求，取各邊最大值讓繪圖區對齊
  const sameNameRequiredPadding$ = combineLatest({
    list: sharedList$,
    categoryLink: categoryLink$
  }).pipe(
    map(({ list, categoryLink }) => maxPadding(
      list
        .filter(d => d.name === pluginName || (categoryLink != null && d.shared.categoryLink === categoryLink))
        .map(d => d.shared.requiredPadding)
        .filter((padding): padding is Padding => !!padding)
    )),
    distinctUntilChanged(isSamePadding)
  )

  // 所有 Plugin（如 Legend）佔用圖表邊緣的空間
  const occupiedPadding$ = sharedList$.pipe(
    map(list => maxPadding(
      list
        .map(d => d.shared.occupiedPadding)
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
    occupiedPadding: occupiedPadding$
  }).pipe(
    debounceTime(0),
    map(data => {
      const requiredPadding = maxPadding([data.ownRequiredPadding, data.sameNameRequiredPadding])
      return maxPadding([data.padding, addPadding(data.occupiedPadding, requiredPadding)])
    }),
    distinctUntilChanged(isSamePadding),
    shareReplay(1)
  )

  return {
    padding$: autoPadding$,
    updateRequiredPadding,
    destroy: () => destroy$.next()
  }
}
