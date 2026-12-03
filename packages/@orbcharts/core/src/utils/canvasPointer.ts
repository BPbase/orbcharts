/**
 * canvas layer 的滑鼠事件分派
 *
 * canvas layer 的 <canvas> 與整張圖表一樣大，若直接接收滑鼠事件，會遮住下層所有 layer（包含其他 canvas layer 與 svg layer）。
 * 因此 core 將 canvas layer 的元素設為 pointer-events: none，改由根 svg 統一分派：
 * - 每個 canvas layer 以 registerCanvasPointerTarget() 登記自己的命中判斷（hitTest）與事件處理（onPointerEvent）
 * - 根 svg 以 capture 監聽滑鼠事件，依 DOM 順序（後面的在上層）找出最上層命中的 canvas layer，只有它收到命中結果，
 *   其他 canvas layer 收到 hit 為 null（可據此發出 mouseout），模擬 SVG 元素的上下層關係
 * - 滑鼠下方若是位於 canvas layer 之上的 svg 元素（例如標籤），則被它遮住的 canvas layer 視為未命中
 */

export type CanvasPointerEventType = 'mousemove' | 'mousedown' | 'click' | 'mouseleave'

export interface CanvasPointerEvent<Hit> {
  type: CanvasPointerEventType
  // 最上層命中時為 hitTest 的回傳值；未命中、被上層遮住或 mouseleave 時為 null
  hit: Hit | null
  // 相對於 canvas（即圖表）左上角的座標（CSS 像素）
  x: number
  y: number
  event: MouseEvent
}

export interface CanvasPointerTarget<Hit> {
  /**
   * 命中判斷：傳入相對於 canvas 左上角的座標（CSS 像素），回傳命中的目標，未命中回傳 null 或 undefined
   */
  hitTest: (x: number, y: number) => Hit | null | undefined
  /**
   * 事件處理：每次滑鼠事件，所有已登記的 canvas layer 都會收到（未命中者 hit 為 null）
   */
  onPointerEvent: (pointerEvent: CanvasPointerEvent<Hit>) => void
  /**
   * 命中時是否阻止事件繼續傳遞（同 SVG 圖形呼叫 event.stopPropagation()，根 svg 上其他的監聽不會收到）。預設 false
   */
  stopPropagation?: boolean
  /**
   * 命中時是否讓 canvas 暫時接收原生滑鼠事件（例如在 canvas 上使用 d3.drag 拖曳圖形）。預設 false。
   * 開啟後，滑鼠移到命中的圖形上時 canvas 會改為 pointer-events: auto，移開後恢復 none。
   */
  nativeEventsOnHit?: boolean
}

interface RegisteredTarget {
  canvas: HTMLCanvasElement
  target: CanvasPointerTarget<unknown>
  // 是否正在接收原生事件（nativeEventsOnHit）
  isNativeActive: boolean
}

interface PointerDispatcher {
  targets: Set<RegisteredTarget>
  destroy: () => void
}

const dispatcherMap = new WeakMap<Element, PointerDispatcher>()

// canvas 外層的 <foreignObject>（core 建立的 canvas layer 元素）
function getForeignObject (canvas: HTMLCanvasElement): SVGElement | null {
  const parent = canvas.parentElement
  return parent instanceof SVGElement && parent.tagName.toLowerCase() === 'foreignobject'
    ? parent
    : null
}

function setPointerEvents (canvas: HTMLCanvasElement, value: 'none' | 'auto' | '') {
  canvas.style.pointerEvents = value
  const foreignObject = getForeignObject(canvas)
  if (foreignObject) {
    foreignObject.style.pointerEvents = value
  }
}

function createPointerDispatcher (root: SVGSVGElement): PointerDispatcher {
  const targets = new Set<RegisteredTarget>()
  let isCursorSet = false

  // 依 DOM 順序排列（後面的在上層）
  const sortTargets = () => Array.from(targets)
    .filter(item => item.canvas.isConnected)
    .sort((a, b) => a.canvas.compareDocumentPosition(b.canvas) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1)

  // 滑鼠下方的 svg 元素若在 canvas 之上，該 canvas 被遮住
  const isCoveredBy = (item: RegisteredTarget, eventTarget: EventTarget | null) => {
    if (!(eventTarget instanceof Element) || eventTarget === root) {
      return false
    }
    // 事件目標是 canvas layer 本身（nativeEventsOnHit 時）
    if (eventTarget === item.canvas || eventTarget.tagName.toLowerCase() === 'canvas' || eventTarget.tagName.toLowerCase() === 'foreignobject') {
      return false
    }
    // eventTarget 在 canvas 之後（DOM 順序）即位於上層
    return !!(item.canvas.compareDocumentPosition(eventTarget) & Node.DOCUMENT_POSITION_FOLLOWING)
  }

  const dispatch = (type: CanvasPointerEventType, event: MouseEvent) => {
    const rect = root.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    const list = sortTargets()

    let winner: RegisteredTarget | null = null
    let winnerHit: unknown = null
    if (type !== 'mouseleave') {
      for (let i = list.length - 1; i >= 0; i--) {
        if (isCoveredBy(list[i], event.target)) {
          continue
        }
        const hit = list[i].target.hitTest(x, y)
        if (hit != null) {
          winner = list[i]
          winnerHit = hit
          break
        }
      }
    }

    // 先通知未命中的（發出 mouseout），再通知命中的（發出 mouseover / mousemove），同 SVG 元素間移動的事件順序
    list.forEach(item => {
      if (item !== winner) {
        item.target.onPointerEvent({ type, hit: null, x, y, event })
      }
    })
    if (winner) {
      winner.target.onPointerEvent({ type, hit: winnerHit, x, y, event })
    }

    // 命中時讓 canvas 接收原生事件（nativeEventsOnHit）
    list.forEach(item => {
      const shouldActive = item === winner && !!item.target.nativeEventsOnHit
      if (shouldActive !== item.isNativeActive) {
        setPointerEvents(item.canvas, shouldActive ? 'auto' : 'none')
        item.isNativeActive = shouldActive
      }
    })

    // cursor：canvas 不接收滑鼠事件，因此設在根 svg 上（同 SVG 版圖形的 cursor: pointer）
    if (type === 'mousemove' || type === 'mouseleave') {
      if (winner && !isCursorSet) {
        root.style.cursor = 'pointer'
        isCursorSet = true
      } else if (!winner && isCursorSet) {
        root.style.cursor = ''
        isCursorSet = false
      }
    }

    // 同 SVG 圖形的 stopPropagation：根 svg 上其他的監聽不會收到
    // （事件目標可能就是根 svg 本身，因此使用 stopImmediatePropagation）
    if (winner && winner.target.stopPropagation && type !== 'mousedown') {
      event.stopImmediatePropagation()
    }
  }

  const onMouseMove = (event: MouseEvent) => dispatch('mousemove', event)
  const onMouseDown = (event: MouseEvent) => dispatch('mousedown', event)
  const onClick = (event: MouseEvent) => dispatch('click', event)
  const onMouseLeave = (event: MouseEvent) => dispatch('mouseleave', event)
  // capture：在根 svg 內其他元素處理之前判斷
  root.addEventListener('mousemove', onMouseMove, true)
  root.addEventListener('mousedown', onMouseDown, true)
  root.addEventListener('click', onClick, true)
  root.addEventListener('mouseleave', onMouseLeave)

  return {
    targets,
    destroy: () => {
      root.removeEventListener('mousemove', onMouseMove, true)
      root.removeEventListener('mousedown', onMouseDown, true)
      root.removeEventListener('click', onClick, true)
      root.removeEventListener('mouseleave', onMouseLeave)
      if (isCursorSet) {
        root.style.cursor = ''
      }
    }
  }
}

/**
 * canvas layer 登記滑鼠命中判斷與事件處理，回傳取消登記的函式（請在 layer 的 cleanup 中呼叫）。
 * canvas 本身不接收滑鼠事件（pointer-events: none），改由根 svg 分派，
 * 同一張圖的多個 canvas layer 只有最上層命中的會收到命中結果，不會互相遮擋。
 */
export function registerCanvasPointerTarget<Hit> (canvas: HTMLCanvasElement, target: CanvasPointerTarget<Hit>): () => void {
  const item: RegisteredTarget = {
    canvas,
    target: target as CanvasPointerTarget<unknown>,
    isNativeActive: false
  }
  let root: SVGSVGElement | null = null
  let rafId: number | null = null
  let destroyed = false

  const attach = () => {
    rafId = null
    if (destroyed) return
    // canvas 可能在 setup 之後才放入根 svg
    setPointerEvents(canvas, 'none')
    root = canvas.closest('svg')
    if (!root) {
      rafId = requestAnimationFrame(attach)
      return
    }
    let dispatcher = dispatcherMap.get(root)
    if (!dispatcher) {
      dispatcher = createPointerDispatcher(root)
      dispatcherMap.set(root, dispatcher)
    }
    dispatcher.targets.add(item)
  }
  attach()

  return () => {
    destroyed = true
    if (rafId != null) {
      cancelAnimationFrame(rafId)
    }
    setPointerEvents(canvas, 'none')
    if (!root) return
    const dispatcher = dispatcherMap.get(root)
    if (!dispatcher) return
    dispatcher.targets.delete(item)
    if (!dispatcher.targets.size) {
      dispatcher.destroy()
      dispatcherMap.delete(root)
    }
  }
}
