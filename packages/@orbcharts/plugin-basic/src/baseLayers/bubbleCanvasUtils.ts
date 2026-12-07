import { bindCanvasHoverEvents } from '../utils/canvasHoverEvents'
import { createHighlightMotion } from '../../../../shared/highlightMotion'
import type { GraphicStyles } from '../types/PluginParams'

export interface CanvasHighlightMotion {
  update(keys: readonly string[], styles: Pick<GraphicStyles, 'unhighlightedOpacity' | 'highlightEnterDuration' | 'highlightLeaveDuration'>): void
  getOpacity(id?: string, base?: number): number
  isOpacityUniform(): boolean
  stop(): void
}

export const createCanvasBubbleHighlight: (redraw: () => void) => CanvasHighlightMotion = createHighlightMotion

/**
 * 泡泡類 canvas Layer（CategoryBubble、RankBubble）共用的工具
 */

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
