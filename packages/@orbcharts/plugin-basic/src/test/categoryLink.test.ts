import { describe, expect, it } from 'vitest'
import { BehaviorSubject, Subject, firstValueFrom } from 'rxjs'
import type { EventData, PluginInfo } from '@orbcharts/core'
import {
  AUTO_CATEGORY_LINK_GROUP,
  createCategoryLink,
  isPointInPlotAreas,
  pickLatestZoomState,
  resolveCategoryLinkGroup
} from '../utils/categoryLink'
import { isPaddingValue, resolvePadding } from '../utils/requiredPadding'
import type { Layout } from '../types/PluginParams'

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

describe('resolveCategoryLinkGroup', () => {
  it("'auto' 為預設群組、'none' 為 null、其他字串為自訂群組", () => {
    expect(resolveCategoryLinkGroup('auto')).toBe(AUTO_CATEGORY_LINK_GROUP)
    expect(resolveCategoryLinkGroup('none')).toBeNull()
    expect(resolveCategoryLinkGroup('price')).toBe('price')
  })
})

describe('pickLatestZoomState', () => {
  it('取 version 最大者，忽略空值', () => {
    const a = { scaleDomain: [0, 5] as [number, number], version: 2 }
    const b = { scaleDomain: [3, 9] as [number, number], version: 7 }
    expect(pickLatestZoomState([a, undefined, b, null])).toBe(b)
    expect(pickLatestZoomState([])).toBeNull()
  })
})

describe('isPointInPlotAreas', () => {
  it('座標在任一繪圖區內', () => {
    const areas = [{ x: 0, y: 0, width: 100, height: 50 }, { x: 0, y: 60, width: 100, height: 40 }]
    expect(isPointInPlotAreas(50, 70, areas)).toBe(true)
    expect(isPointInPlotAreas(50, 55, areas)).toBe(false)
  })
})

describe('百分比留白', () => {
  it('isPaddingValue：數字或百分比字串', () => {
    expect(isPaddingValue(20)).toBe(true)
    expect(isPaddingValue('30%')).toBe(true)
    expect(isPaddingValue('12.5%')).toBe(true)
    expect(isPaddingValue('30')).toBe(false)
    expect(isPaddingValue('30px')).toBe(false)
  })

  it('resolvePadding：上下相對於高、左右相對於寬', () => {
    expect(resolvePadding({ top: '70%', right: 20, bottom: '10%', left: '5%' }, { width: 800, height: 500 }))
      .toEqual({ top: 350, right: 20, bottom: 50, left: 40 })
  })
})

// ---- 多個 controller 透過模擬的 plugins$、event$ 同步 ----

function createFakeChart () {
  const plugins$ = new BehaviorSubject<PluginInfo[]>([])
  const event$ = new Subject<EventData>()
  let seq = 0
  const addPlugin = (shownLayers: string[] = []) => {
    const id = `p${++seq}`
    plugins$.next([...plugins$.getValue(), { id, name: 'GridPlot', elementType: 'svg', shownLayers, params: {}, shared: {}, layerElementTypes: {} }])
    const updateShared = (patch: Record<string, unknown>) => {
      plugins$.next(plugins$.getValue().map(p => p.id === id ? { ...p, shared: { ...p.shared, ...patch } } : p))
    }
    return { updateShared }
  }
  return { plugins$, event$, addPlugin }
}

const layout = (top: number, height: number): Layout => ({ top, left: 40, right: 20, bottom: 500 - top - height, width: 740, height, rootWidth: 800, rootHeight: 500 })

function createLink (chart: ReturnType<typeof createFakeChart>, categoryLink: string, top: number, height: number, shownLayers: string[] = [], unit$?: BehaviorSubject<'time' | 'band'>) {
  const { updateShared } = chart.addPlugin(shownLayers)
  return createCategoryLink({
    pluginName: 'GridPlot', unit$,
    categoryLink$: new BehaviorSubject(categoryLink),
    layout$: new BehaviorSubject(layout(top, height)),
    plugins$: chart.plugins$,
    event$: chart.event$,
    eventTrigger$: chart.event$,
    updateShared
  })
}

describe('createCategoryLink', () => {
  it('同組時間面板同步毫秒範圍，索引面板保持獨立，切換尺度時清除舊範圍', async () => {
    const chart = createFakeChart()
    const mode = new BehaviorSubject<'time' | 'band'>('time')
    const a = createLink(chart, 'auto', 0, 140, [], mode)
    const b = createLink(chart, 'auto', 160, 140, [], new BehaviorSubject<'time' | 'band'>('time'))
    const c = createLink(chart, 'auto', 320, 140)
    a.zoom([1700000000000, 1700000000100], 'CategoryZoom')
    expect(await firstValueFrom(b.zoomScaleDomain$)).toEqual([1700000000000, 1700000000100])
    expect(await firstValueFrom(c.zoomScaleDomain$)).toBeNull()
    mode.next('band')
    expect(await firstValueFrom(a.zoomScaleDomain$)).toBeNull()
    c.zoom([2, 7], 'CategoryZoom')
    expect(await firstValueFrom(a.zoomScaleDomain$)).toEqual([2, 7])
    expect(await firstValueFrom(b.zoomScaleDomain$)).toEqual([1700000000000, 1700000000100])
    for (const link of [a, b, c]) link.destroy()
  })

  it('同組的縮放即時同步；不同組、none 不同步', async () => {
    const chart = createFakeChart()
    const a = createLink(chart, 'auto', 0, 300)
    const b = createLink(chart, 'auto', 320, 150)
    const c = createLink(chart, 'other', 0, 300)
    const d = createLink(chart, 'none', 0, 300)

    a.zoom([3, 9], 'CategoryZoom')
    expect(await firstValueFrom(b.zoomScaleDomain$)).toEqual([3, 9])
    expect(await firstValueFrom(c.zoomScaleDomain$)).toBeNull()
    expect(await firstValueFrom(d.zoomScaleDomain$)).toBeNull()

    d.zoom([1, 2], 'CategoryZoom')
    expect(await firstValueFrom(d.zoomScaleDomain$)).toEqual([1, 2])
    expect(await firstValueFrom(a.zoomScaleDomain$)).toEqual([3, 9])
  })

  it('之後加入的 Plugin 由 shared 取得目前的縮放', async () => {
    const chart = createFakeChart()
    const a = createLink(chart, 'auto', 0, 300)
    a.zoom([2, 6], 'CategoryZoom')
    await sleep(150) // 縮放結果寫入 shared（debounce 100ms）
    const late = createLink(chart, 'auto', 320, 150)
    expect(await firstValueFrom(late.zoomScaleDomain$)).toEqual([2, 6])
  })

  it('同組的繪圖區包含其他 Plugin；none 只有自己', async () => {
    const chart = createFakeChart()
    const a = createLink(chart, 'auto', 0, 300)
    createLink(chart, 'auto', 320, 150)
    const none = createLink(chart, 'none', 0, 300)
    expect((await firstValueFrom(a.linkedPlotAreas$)).map(area => area.y)).toEqual([0, 320])
    expect((await firstValueFrom(none.linkedPlotAreas$)).map(area => area.y)).toEqual([0])
  })

  it('categoryAxisShown$：依自己的 shownLayers 是否有 CategoryAxis', async () => {
    const chart = createFakeChart()
    const withAxis = createLink(chart, 'auto', 0, 300, ['Bar', 'CategoryAxis'])
    const withoutAxis = createLink(chart, 'auto', 320, 150, ['Bar'])
    expect(await firstValueFrom(withAxis.categoryAxisShown$)).toBe(true)
    expect(await firstValueFrom(withoutAxis.categoryAxisShown$)).toBe(false)
  })
})
