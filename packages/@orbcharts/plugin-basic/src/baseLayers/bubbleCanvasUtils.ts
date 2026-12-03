import * as d3 from 'd3'
import { bindCanvasHoverEvents } from '../utils/canvasHoverEvents'

/**
 * 泡泡類 canvas Layer（RaisedBubble、RankedBubble）共用的工具
 */

// 清除 highlight 時淡回的時間（同 SVG 版 transition('highlight').duration(200)，ease 為 d3 預設的 easeCubic）
const HIGHLIGHT_CLEAR_DURATION = 200

export interface CanvasBubbleHighlight {
  // 依 highlight 狀態取得透明度；baseOpacity 為該泡泡原本的透明度（valueLinearOpacity 計算結果）
  getOpacity: (id: string, baseOpacity: number) => number
  update: (ids: string[], unhighlightedOpacity: number) => void
  stop: () => void
}

/**
 * highlight 狀態（模擬 SVG 版 highlightBubbles）
 * - 有 highlight：立即將 highlight 的泡泡設為原本透明度、其餘設為 unhighlightedOpacity
 * - 清除 highlight：未 highlight 的泡泡以 200ms（easeCubic）從 unhighlightedOpacity 淡回原本透明度
 */
export function createCanvasBubbleHighlight (redraw: () => void): CanvasBubbleHighlight {
  let highlightIds = new Set<string>()
  let unhighlightedOpacity = 1
  let fade = 1
  let fadingFromIds = new Set<string>()
  let timer: d3.Timer | null = null

  const stop = () => {
    timer?.stop()
    timer = null
  }

  return {
    getOpacity: (id, baseOpacity) => {
      if (highlightIds.size) {
        return highlightIds.has(id) ? baseOpacity : unhighlightedOpacity
      }
      if (fade < 1 && fadingFromIds.size && !fadingFromIds.has(id)) {
        return unhighlightedOpacity + (baseOpacity - unhighlightedOpacity) * d3.easeCubic(fade)
      }
      return baseOpacity
    },
    update: (ids, _unhighlightedOpacity) => {
      stop()
      unhighlightedOpacity = _unhighlightedOpacity
      if (ids.length) {
        highlightIds = new Set(ids)
        fade = 1
        fadingFromIds = new Set()
        redraw()
        return
      }
      if (!highlightIds.size) {
        // 本來就沒有 highlight，不需淡回
        redraw()
        return
      }
      fadingFromIds = highlightIds
      highlightIds = new Set()
      fade = 0
      timer = d3.timer(elapsed => {
        fade = Math.min(1, elapsed / HIGHLIGHT_CLEAR_DURATION)
        redraw()
        if (fade >= 1) {
          stop()
          fadingFromIds = new Set()
        }
      })
    },
    stop
  }
}

export type CanvasPointerEventName = 'mouseover' | 'mousemove' | 'mouseout' | 'click'

/**
 * 以座標命中判斷模擬 SVG 元素的滑鼠事件（mouseover / mousemove / mouseout / click），由 core 統一分派
 * SVG 版泡泡未呼叫 stopPropagation，因此這裡也不阻止事件冒泡到根 svg
 * hitTest 的座標為相對於 canvas（圖表）左上角的 CSS 像素
 * @returns 解除事件監聽的函式
 */
export function bindCanvasPointerEvents<T> ({
  canvas,
  hitTest,
  getKey,
  emit
}: {
  canvas: HTMLCanvasElement
  hitTest: (x: number, y: number) => T | null
  getKey: (item: T) => string
  emit: (eventName: CanvasPointerEventName, item: T, event: MouseEvent) => void
}) {
  const events = bindCanvasHoverEvents<T>({
    canvas,
    hitTest,
    isSameTarget: (a, b) => getKey(a) === getKey(b),
    emit
  })
  return events.destroy
}

/**
 * 合併同一個影格內的多次重繪要求（例如多個補間動畫同時更新）
 */
export function createDrawScheduler (draw: () => void) {
  let scheduled = false
  let stopped = false
  return {
    request: () => {
      if (scheduled || stopped) return
      scheduled = true
      queueMicrotask(() => {
        scheduled = false
        if (!stopped) draw()
      })
    },
    stop: () => {
      stopped = true
    }
  }
}
