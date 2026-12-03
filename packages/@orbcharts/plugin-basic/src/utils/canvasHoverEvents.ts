import { registerCanvasPointerTarget } from '@orbcharts/core'
import type { CanvasPointerEvent } from '@orbcharts/core'

export type CanvasHoverEventName = 'mouseover' | 'mousemove' | 'mouseout' | 'click'

/**
 * canvas layer 的滑鼠事件：透過 core 的 registerCanvasPointerTarget 由根 svg 分派（多個 canvas layer 不互相遮擋），
 * 並依命中變化發出與 SVG 版相同的 mouseover / mousemove / mouseout / click
 * - hitTest 的座標為相對於 canvas（圖表）左上角的 CSS 像素
 * - 回傳的物件可取得目前 hover 的目標，以及以最後的滑鼠位置重新判斷（圖形移動到靜止的滑鼠下方時）
 */
export function bindCanvasHoverEvents<T> ({ canvas, hitTest, isSameTarget, emit, stopPropagation = false, nativeEventsOnHit = false }: {
  canvas: HTMLCanvasElement
  hitTest: (x: number, y: number) => T | null | undefined
  // 是否為同一個圖形（預設比對參照）
  isSameTarget?: (a: T, b: T) => boolean
  emit: (eventName: CanvasHoverEventName, target: T, event: MouseEvent) => void
  // 命中時是否阻止事件繼續傳遞（同 SVG 版圖形呼叫 stopPropagation）
  stopPropagation?: boolean
  // 命中時讓 canvas 接收原生滑鼠事件（例如 d3.drag）
  nativeEventsOnHit?: boolean
}) {
  const isSame = isSameTarget ?? ((a: T, b: T) => a === b)
  let hovered: T | null = null

  const onPointerEvent = ({ type, hit, event }: CanvasPointerEvent<T>) => {
    if (type === 'mousemove') {
      if (hovered && (!hit || !isSame(hovered, hit))) {
        emit('mouseout', hovered, event)
        hovered = null
      }
      if (!hit) return
      if (!hovered) {
        hovered = hit
        emit('mouseover', hit, event)
      }
      emit('mousemove', hit, event)
    } else if (type === 'mouseleave') {
      if (hovered) {
        emit('mouseout', hovered, event)
        hovered = null
      }
    } else if (type === 'click') {
      if (hit) {
        emit('click', hit, event)
      }
    }
  }

  const unregister = registerCanvasPointerTarget<T>(canvas, {
    hitTest,
    onPointerEvent,
    stopPropagation,
    nativeEventsOnHit
  })

  return {
    getHovered: () => hovered,
    destroy: () => {
      unregister()
      hovered = null
    }
  }
}
