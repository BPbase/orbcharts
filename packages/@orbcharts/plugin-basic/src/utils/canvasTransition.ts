import * as d3 from 'd3'

/**
 * canvas 的補間動畫引擎：模擬 d3 data join + transition 的行為
 * - 以 key 對應前後兩次的資料（同 d3 的 key function）
 * - update：從「目前畫面上的狀態」補間到新的目標狀態（動畫中途更新時會接續播放，同 d3 的 interrupt）
 * - enter：新出現的項目從 enter() 回傳的狀態開始補間
 * - exit：消失的項目立即移除（同 d3 的 exit().remove()）
 * - 每個項目可有自己的 delay（例如依類別索引逐一延遲）
 * 每個影格依項目順序呼叫 draw()，由呼叫端負責實際繪製
 */
export interface CanvasTransitionConfig<T> {
  key: (item: T) => string
  // 進場的起始狀態
  enter: (target: T) => T
  // 補間：t 為已套用 ease 的進度（0 ~ 1）
  interpolate: (from: T, to: T, t: number) => T
  // 繪製目前所有項目的狀態（依 update 傳入的順序）
  draw: (items: T[]) => void
}

export interface CanvasTransitionOptions<T> {
  duration: number
  ease: (t: number) => number
  delay?: (item: T, index: number) => number
}

interface TransitionItem<T> {
  from: T
  to: T
  current: T
  delay: number
}

export interface CanvasTransition<T> {
  // 設定新的目標狀態並開始補間
  update: (targets: T[], options: CanvasTransitionOptions<T>) => void
  // 以目前狀態重新繪製（例如 highlight 或外層變形改變時）
  redraw: () => void
  // 目前畫面上的狀態（依繪製順序），可用於命中判斷
  getCurrent: () => T[]
  stop: () => void
}

export function createCanvasTransition<T> (config: CanvasTransitionConfig<T>): CanvasTransition<T> {
  let items: TransitionItem<T>[] = []
  let itemMap = new Map<string, TransitionItem<T>>()
  let timer: d3.Timer | null = null
  let duration = 0
  let ease: (t: number) => number = d3.easeCubic

  const getCurrent = () => items.map(item => item.current)

  const stopTimer = () => {
    if (timer) {
      timer.stop()
      timer = null
    }
  }

  const frame = (elapsed: number) => {
    let done = true
    for (const item of items) {
      // 已到達目標的項目不再補間（避免每個影格重新建立物件）
      if (item.current === item.to) {
        continue
      }
      const progress = duration > 0 ? (elapsed - item.delay) / duration : 1
      if (progress < 1) {
        done = false
      }
      if (progress <= 0 && item.current === item.from) {
        continue
      }
      item.current = progress >= 1
        ? item.to
        : config.interpolate(item.from, item.to, ease(Math.max(0, progress)))
    }
    config.draw(getCurrent())
    if (done) {
      stopTimer()
    }
  }

  return {
    update: (targets, options) => {
      stopTimer()
      duration = options.duration
      ease = options.ease

      const nextMap = new Map<string, TransitionItem<T>>()
      items = targets.map((target, index) => {
        const key = config.key(target)
        const previous = itemMap.get(key)
        // 有前一個狀態時從「目前畫面上的狀態」開始，否則從進場狀態開始
        const from = previous ? previous.current : config.enter(target)
        const item: TransitionItem<T> = {
          from,
          to: target,
          current: from,
          delay: options.delay ? options.delay(target, index) : 0
        }
        nextMap.set(key, item)
        return item
      })
      // 不在新目標中的項目即移除（同 d3 exit().remove()）
      itemMap = nextMap

      if (duration <= 0 && items.every(item => item.delay <= 0)) {
        items.forEach(item => { item.current = item.to })
        config.draw(getCurrent())
        return
      }
      frame(0)
      timer = d3.timer(frame)
    },
    redraw: () => {
      config.draw(getCurrent())
    },
    getCurrent,
    stop: stopTimer
  }
}

/**
 * 補間兩個 DOMMatrix（逐一補間 a ~ f），用於模擬 SVG 群組 transform 的 transition
 */
export function interpolateMatrix (from: DOMMatrix, to: DOMMatrix, t: number): DOMMatrix {
  const lerp = (a: number, b: number) => a + (b - a) * t
  return new DOMMatrix([
    lerp(from.a, to.a), lerp(from.b, to.b),
    lerp(from.c, to.c), lerp(from.d, to.d),
    lerp(from.e, to.e), lerp(from.f, to.f)
  ])
}
