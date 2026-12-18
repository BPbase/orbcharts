import * as d3 from 'd3'

/**
 * 根 svg 共用的縮放手勢分派
 *
 * 所有 Plugin 共用同一個根 svg；d3.zoom 的事件命名空間與縮放狀態（__zoom）都存在元素上，
 * 多個 Layer 各自在根 svg 掛 d3.zoom 會互相覆蓋。因此每個根 svg 只掛一個 d3.zoom，
 * 依手勢開始時滑鼠的位置找出負責的目標（例如滑鼠所在面板的群組中的 CategoryZoom），
 * 各目標各自保存縮放狀態（transform）。滑鼠不在任何目標的範圍內時不攔截（頁面可正常捲動）。
 */

export interface ZoomTarget {
  /** 座標（相對根 svg 左上角）是否由此目標處理 */
  hitTest: (x: number, y: number) => boolean
  /** 在 d3 讀取手勢起點前，將既有縮放狀態對齊本次命中的面板。 */
  prepareTransform?: (current: d3.ZoomTransform) => d3.ZoomTransform
  /** 縮放中：可修改 event.transform（例如限制縮放範圍），修改後的值會保存為此目標的縮放狀態 */
  onZoom: (event: d3.D3ZoomEvent<Element, unknown>) => void
}

interface RegisteredZoomTarget extends ZoomTarget {
  transform: d3.ZoomTransform
}

interface ZoomDispatcher {
  targets: RegisteredZoomTarget[]
  active: RegisteredZoomTarget | null
}

const dispatchers = new WeakMap<Element, ZoomDispatcher>()

function getPointerPosition (event: any, element: Element): [number, number] | null {
  const source = event && event.touches && event.touches.length ? event.touches[0] : event
  if (!source || typeof source.clientX !== 'number') return null
  return d3.pointer(source, element)
}

function bindDispatcher (element: Element, dispatcher: ZoomDispatcher) {
  const zoom = d3.zoom<Element, unknown>()
    .filter(function (event: any) {
      // 同 d3.zoom 的預設：ctrl 只允許滾輪（觸控板縮放），不處理右鍵等其他按鍵
      if ((event.ctrlKey && event.type !== 'wheel') || event.button) return false
      const position = getPointerPosition(event, element)
      if (!position) return false
      const target = dispatcher.targets.find(t => t.hitTest(position[0], position[1])) ?? null
      if (!target) return false
      const transform = target.prepareTransform?.(target.transform) ?? target.transform
      if (dispatcher.active !== target || transform !== target.transform) {
        target.transform = transform
        dispatcher.active = target
        // 換成此目標的縮放狀態（d3.zoom 在 filter 之後才讀取 __zoom）
        ;(element as any).__zoom = target.transform
      }
      return true
    })
    .on('zoom', (event: d3.D3ZoomEvent<Element, unknown>) => {
      const target = dispatcher.active
      if (!target) return
      target.onZoom(event)
      target.transform = event.transform
    })
  d3.select(element).call(zoom)
}

/** 登記縮放目標，回傳解除登記的函式 */
export function registerZoomTarget (element: Element, target: ZoomTarget): () => void {
  let dispatcher = dispatchers.get(element)
  if (!dispatcher) {
    dispatcher = { targets: [], active: null }
    dispatchers.set(element, dispatcher)
    bindDispatcher(element, dispatcher)
  }
  const registered: RegisteredZoomTarget = { ...target, transform: d3.zoomIdentity }
  dispatcher.targets.push(registered)

  return () => {
    const current = dispatchers.get(element)
    if (!current) return
    current.targets = current.targets.filter(t => t !== registered)
    if (current.active === registered) {
      current.active = null
    }
    if (!current.targets.length) {
      // 沒有目標時移除 d3.zoom 的監聽（含滾輪的 preventDefault）
      d3.select(element).on('.zoom', null)
      delete (element as any).__zoom
      dispatchers.delete(element)
    }
  }
}
