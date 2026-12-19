import { directPanUpdates } from './directPan'
import {
  Observable, of,
  Subject,
  combineLatest,
  merge,
  map,
  filter,
  scan,
  startWith,
  switchMap,
  debounceTime,
  distinctUntilChanged,
  shareReplay,
  takeUntil,
  EMPTY
} from 'rxjs'
import type { EventData, PluginInfo } from '@orbcharts/core'
import { panelAreas } from './panel/layout'
import type { ContainerPositionScaled, Layout } from '../types/PluginParams'

/**
 * 共用類別軸（categoryLink）：同一個群組的類別軸 Plugin（GridPlot、RankPlot、RangePlot）
 * 共用縮放、輔助線，並對齊繪圖區。
 * 資訊透過 Plugin 的 shared 公開（低頻：群組、繪圖區、縮放結果）；縮放過程以 'zoom' 事件即時同步。
 */

/** categoryLink 參數：'auto' 為預設群組、'none' 不同步、其他字串為自訂群組 */
export type CategoryLinkParam = 'auto' | 'none' | string

/** 'auto' 對應的內部群組名稱 */
export const AUTO_CATEGORY_LINK_GROUP = '__orbcharts_auto__'

/** 繪圖區（扣除留白）在圖表中的位置 */
export interface PlotArea {
  x: number
  y: number
  width: number
  height: number
}

/** 縮放狀態：等距軸用類別索引，連續時間軸用 epoch 毫秒；version 越大越新 */
export interface CategoryZoomState {
  unit?: 'time' | 'band'
  scaleDomain: [number, number]
  version: number
}

/** 透過 updateShared() 公開、出現在 context.plugins$ 的 shared 內容 */
export interface CategoryLinkShared {
  categoryUnit?: 'time' | 'band'
  /** 用來在 plugins$ 中找到自己的識別字 */
  categoryLinkId: string
  /** 解析後的群組名稱（'none' 時為 null） */
  categoryLink: string | null
  plotArea: PlotArea
  gridAxisPositions?: ContainerPositionScaled[]
  /** 由此 Plugin 的縮放手勢產生的縮放狀態 */
  categoryZoom?: CategoryZoomState
}

/** Plugin 提供給 CategoryZoom、CategoryGuide 等 Layer 的介面 */
export interface CategoryLinkController {
  /** 解析後的群組名稱（null 為不同步） */
  group$: Observable<string | null>
  /** 自己的繪圖區 */
  plotArea$: Observable<PlotArea>
  /** 同組所有 Plugin 的繪圖區（含自己；不同步時只有自己） */
  linkedPlotAreas$: Observable<PlotArea[]>
  /** 目前的縮放範圍（類別索引或 epoch 毫秒）；null 為沒有縮放，使用參數的 categoryScale */
  zoomScaleDomain$: Observable<[number, number] | null>
  /** 此 Plugin 是否顯示 CategoryAxis（CategoryGuide 的 labelVisible: 'auto' 使用） */
  categoryAxisShown$: Observable<boolean>
  /** 由縮放手勢呼叫：更新縮放範圍、發出 'zoom' 事件並同步同組 */
  zoom: (scaleDomain: [number, number], layerName: string) => void
  destroy: () => void
}

/** 解析 categoryLink 參數 */
export function resolveCategoryLinkGroup (categoryLink: CategoryLinkParam | undefined): string | null {
  if (categoryLink === 'none') {
    return null
  }
  if (categoryLink === 'auto' || categoryLink == null || categoryLink === '') {
    return AUTO_CATEGORY_LINK_GROUP
  }
  return categoryLink
}

/** 由多個縮放狀態中取最新的（version 最大） */
export function pickLatestZoomState (states: (CategoryZoomState | null | undefined)[]): CategoryZoomState | null {
  return states.reduce<CategoryZoomState | null>((latest, state) => {
    if (!state) return latest
    return !latest || state.version > latest.version ? state : latest
  }, null)
}

/** 座標是否在任一繪圖區內 */
export function isPointInPlotAreas (x: number, y: number, plotAreas: PlotArea[]): boolean {
  return plotAreas.some(area => x >= area.x && x <= area.x + area.width && y >= area.y && y <= area.y + area.height)
}

const isSamePlotArea = (a: PlotArea, b: PlotArea) =>
  a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height

const isSameDomain = (a: [number, number] | null, b: [number, number] | null) =>
  a === b || (!!a && !!b && a[0] === b[0] && a[1] === b[1])

// 縮放狀態的版本號：同一個頁面中遞增，用來判斷同組中哪個縮放最新
let zoomVersion = 0
let linkIdSeq = 0

export function createCategoryLink ({ pluginName, categoryLink$, unit$ = of('band'), layout$, plugins$, event$, eventTrigger$, updateShared }: {
  pluginName: string
  unit$?: Observable<'time' | 'band'>
  categoryLink$: Observable<CategoryLinkParam>
  layout$: Observable<Layout>
  plugins$: Observable<readonly PluginInfo[]>
  event$: Observable<EventData>
  eventTrigger$: Subject<EventData>
  updateShared: (patch: Record<string, unknown>) => void
}): CategoryLinkController {
  const destroy$ = new Subject<void>()
  const linkId = `categoryLink-${++linkIdSeq}`

  const group$ = categoryLink$.pipe(
    map(resolveCategoryLinkGroup),
    distinctUntilChanged(),
    shareReplay(1)
  )
  let currentGroup: string | null = null
  group$.pipe(takeUntil(destroy$)).subscribe(group => {
    currentGroup = group
  })

  let currentUnit: 'time' | 'band' = 'band'
  unit$.pipe(distinctUntilChanged(), takeUntil(destroy$)).subscribe(unit => {
    if (unit === currentUnit) return
    currentUnit = unit
    updateShared({ categoryZoom: undefined })
  })

  const plotArea$ = layout$.pipe(
    map(layout => ({ x: layout.left, y: layout.top, width: layout.width, height: layout.height })),
    distinctUntilChanged(isSamePlotArea),
    shareReplay(1)
  )

  // 公開群組與繪圖區（plotArea 由留白決定，但沒有 Plugin 以 plotArea 計算留白，不會互相觸發）
  combineLatest({ group: group$, plotArea: plotArea$, unit: unit$ }).pipe(
    takeUntil(destroy$)
  ).subscribe(({ group, plotArea, unit }) => {
    updateShared({ categoryLinkId: linkId, categoryLink: group, plotArea, categoryUnit: unit })
  })

  const linkSharedList$ = plugins$.pipe(
    map(plugins => plugins
      .map(plugin => ({ info: plugin, shared: (plugin.shared ?? {}) as Partial<CategoryLinkShared> }))
      .filter(d => !!d.shared.categoryLinkId)
    ),
    shareReplay(1)
  )

  const self$ = linkSharedList$.pipe(
    map(list => list.find(d => d.shared.categoryLinkId === linkId)?.info ?? null)
  )

  const categoryAxisShown$ = self$.pipe(
    map(info => !!info && info.shownLayers.includes('CategoryAxis')),
    distinctUntilChanged(),
    shareReplay(1)
  )

  const linkedPlotAreas$ = combineLatest({
    group: group$,
    unit: unit$,
    list: linkSharedList$,
    plotArea: plotArea$
  }).pipe(
    map(({ group, list, plotArea, unit }) => {
      const self = list.find(d => d.shared.categoryLinkId === linkId)
      const own = panelAreas(plotArea, self?.shared.gridAxisPositions)
      if (group === null) return own
      const areas = list
        .filter(d => (d.shared.categoryUnit ?? 'band') === unit && d.shared.categoryLink === group && d.shared.categoryLinkId !== linkId && d.shared.plotArea)
        .flatMap(d => panelAreas(d.shared.plotArea as PlotArea, d.shared.gridAxisPositions))
      return [...own, ...areas]
    }),
    distinctUntilChanged((a, b) => a.length === b.length && a.every((area, i) => isSamePlotArea(area, b[i]))),
    shareReplay(1)
  )

  // ---- 縮放 ----
  const localZoom$ = new Subject<CategoryZoomState>()

  const zoomState$ = combineLatest([group$, unit$]).pipe(
    switchMap(([group, unit]) => {
      // 同組其他 Plugin 的縮放：縮放過程以事件即時同步，之後加入的 Plugin 由 shared 取得目前的狀態
      const groupEvents$ = group === null
        ? EMPTY
        : event$.pipe(
          filter(event => event.eventName === 'zoom'
            && !!event.data
            && (event.data.categoryUnit ?? 'band') === unit
            && event.data.categoryLink === group
            && typeof event.data.version === 'number'
            && Array.isArray(event.data.scaleDomain)),
          map(event => ({ scaleDomain: event.data.scaleDomain, version: event.data.version } as CategoryZoomState))
        )
      const groupShared$ = group === null
        ? EMPTY
        : linkSharedList$.pipe(
          map(list => pickLatestZoomState(list
            .filter(d => d.shared.categoryLink === group && d.shared.categoryLinkId !== linkId)
            .map(d => d.shared.categoryZoom).filter(z => z && (z.unit ?? 'band') === unit))),
          filter((state): state is CategoryZoomState => !!state)
        )
      return merge(localZoom$, groupEvents$, groupShared$).pipe(
        scan<CategoryZoomState, CategoryZoomState | null>((latest, state) => pickLatestZoomState([latest, state]), null),
        startWith(null as CategoryZoomState | null)
      )
    }),
    distinctUntilChanged((a, b) => a?.version === b?.version),
    shareReplay(1)
  )

  const zoomScaleDomain$ = zoomState$.pipe(
    map(state => state ? state.scaleDomain : null),
    distinctUntilChanged(isSameDomain),
    shareReplay(1)
  )
  // 先訂閱，避免在 Layer 訂閱前發生的縮放遺失
  zoomScaleDomain$.pipe(takeUntil(destroy$)).subscribe()

  // 縮放結果寫入 shared（降低頻率，縮放過程由事件同步）
  localZoom$.pipe(
    debounceTime(100),
    takeUntil(destroy$)
  ).subscribe(state => {
    if ((state.unit ?? 'band') === currentUnit) updateShared({ categoryZoom: state })
  })

  const zoom = (scaleDomain: [number, number], layerName: string) => {
    const domain: [number, number] = [...scaleDomain]
    if (directPanUpdates.has(scaleDomain)) directPanUpdates.add(domain)
    const state: CategoryZoomState = { ...(currentUnit === 'time' ? { unit: currentUnit } : {}), scaleDomain: domain, version: ++zoomVersion }
    localZoom$.next(state)
    eventTrigger$.next({
      eventName: 'zoom',
      pluginName,
      layerName,
      target: null,
      data: { ...(state.unit ? { categoryUnit: state.unit } : {}), scaleDomain: state.scaleDomain, categoryLink: currentGroup, version: state.version }
    })
  }

  return {
    group$,
    plotArea$,
    linkedPlotAreas$,
    zoomScaleDomain$,
    categoryAxisShown$,
    zoom,
    destroy: () => {
      destroy$.next()
      destroy$.complete()
      localZoom$.complete()
    }
  }
}

/**
 * 滑鼠在圖表上的位置（相對根 svg 左上角）。
 * 在 window 的 capture 階段監聽（早於 d3 拖曳手勢）：圖形命中時可能 stopPropagation，在根 svg 監聽會漏掉事件
 */
export function rootPointerMoveObservable (rootNode: Element | null): Observable<{ x: number, y: number }> {
  return new Observable<{ x: number, y: number }>(subscriber => {
    if (!rootNode) return
    const source = rootNode.ownerDocument.defaultView ?? rootNode.ownerDocument
    const handler = (event: Event) => {
      if (!(event instanceof MouseEvent)) return
      if (!(event.target instanceof Node) || !rootNode.contains(event.target)) return
      const rect = rootNode.getBoundingClientRect()
      subscriber.next({ x: event.clientX - rect.left, y: event.clientY - rect.top })
    }
    source.addEventListener('mousemove', handler, true)
    return () => source.removeEventListener('mousemove', handler, true)
  })
}

/**
 * 輔助線是否顯示：滑鼠在同組任一 Plugin 的繪圖區內（不同步時為自己的繪圖區）
 * 滑鼠移出根 svg 時為 false
 */
export function linkedPointerActiveObservable ({ rootNode, linkedPlotAreas$ }: {
  rootNode: Element | null
  linkedPlotAreas$: Observable<PlotArea[]>
}): Observable<boolean> {
  const leave$ = new Observable<null>(subscriber => {
    if (!rootNode) return
    const handler = () => subscriber.next(null)
    rootNode.addEventListener('mouseleave', handler)
    return () => rootNode.removeEventListener('mouseleave', handler)
  })
  return combineLatest({
    pointer: merge(rootPointerMoveObservable(rootNode), leave$),
    plotAreas: linkedPlotAreas$
  }).pipe(
    map(({ pointer, plotAreas }) => !!pointer && isPointInPlotAreas(pointer.x, pointer.y, plotAreas)),
    distinctUntilChanged()
  )
}

/** CategoryGuide 的 labelVisible：'auto' 為此 Plugin 顯示 CategoryAxis 時才顯示標籤 */
export type CategoryGuideLabelVisible = boolean | 'auto'

/** CategoryGuide 的 labelVisible 參數是否合法 */
export function isCategoryGuideLabelVisible (value: unknown): value is CategoryGuideLabelVisible {
  return typeof value === 'boolean' || value === 'auto'
}

/**
 * CategoryGuide 共用：
 * - active$：滑鼠是否在同組任一繪圖區內（輔助線是否顯示）
 * - layerParams$：labelVisible 為 'auto' 時依此 Plugin 是否顯示 CategoryAxis 解析為 boolean
 * - gate：只在 active 時傳遞滑鼠對應的類別位置
 * - clear$：滑鼠離開同組的繪圖區時發出（清除輔助線）
 */
export function categoryGuideLinkObservables<Params extends { labelVisible: CategoryGuideLabelVisible }> ({ rootNode, categoryLink, layerParams$ }: {
  rootNode: Element | null
  categoryLink: CategoryLinkController
  layerParams$: Observable<Params>
}) {
  const active$ = linkedPointerActiveObservable({
    rootNode,
    linkedPlotAreas$: categoryLink.linkedPlotAreas$
  }).pipe(
    startWith(false),
    distinctUntilChanged(),
    shareReplay(1)
  )

  const resolvedLayerParams$ = combineLatest({
    layerParams: layerParams$,
    categoryAxisShown: categoryLink.categoryAxisShown$
  }).pipe(
    map(({ layerParams, categoryAxisShown }) => ({
      ...layerParams,
      labelVisible: layerParams.labelVisible === 'auto' ? categoryAxisShown : layerParams.labelVisible
    }) as Params & { labelVisible: boolean }),
    shareReplay(1)
  )

  const gate = <T>(position$: Observable<T>): Observable<T> => combineLatest({
    position: position$,
    active: active$
  }).pipe(
    filter(({ active }) => active),
    map(({ position }) => position)
  )

  const clear$ = active$.pipe(
    filter(active => !active)
  )

  return { active$, layerParams$: resolvedLayerParams$, gate, clear$ }
}
