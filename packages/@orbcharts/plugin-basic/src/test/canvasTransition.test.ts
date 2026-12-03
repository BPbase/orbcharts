import { describe, expect, it } from 'vitest'
import * as d3 from 'd3'
import { createCanvasTransition } from '../utils/canvasTransition'

interface Item { id: string, value: number }

function createRecorder () {
  const frames: Item[][] = []
  const transition = createCanvasTransition<Item>({
    key: item => item.id,
    enter: target => ({ ...target, value: 0 }),
    interpolate: (from, to, t) => ({ ...to, value: from.value + (to.value - from.value) * t }),
    draw: items => { frames.push(items) }
  })
  return { frames, transition }
}

describe('createCanvasTransition', () => {
  it('duration 0 時立即繪製目標狀態', () => {
    const { frames, transition } = createRecorder()
    transition.update([{ id: 'a', value: 10 }], { duration: 0, ease: d3.easeLinear })
    expect(frames[frames.length - 1]).toEqual([{ id: 'a', value: 10 }])
  })

  it('新出現的項目從 enter 狀態開始，第一個影格尚未補間', () => {
    const { frames, transition } = createRecorder()
    transition.update([{ id: 'a', value: 10 }], { duration: 1000, ease: d3.easeLinear })
    expect(frames[0]).toEqual([{ id: 'a', value: 0 }])
    transition.stop()
  })

  it('依 key 對應：既有項目從目前狀態接續，消失的項目移除', () => {
    const { transition } = createRecorder()
    transition.update([{ id: 'a', value: 10 }, { id: 'b', value: 20 }], { duration: 0, ease: d3.easeLinear })
    transition.update([{ id: 'b', value: 30 }], { duration: 0, ease: d3.easeLinear })
    expect(transition.getCurrent()).toEqual([{ id: 'b', value: 30 }])
  })

  it('補間結束後到達目標狀態', async () => {
    const { frames, transition } = createRecorder()
    transition.update([{ id: 'a', value: 10 }], { duration: 30, ease: d3.easeLinear })
    await new Promise(resolve => setTimeout(resolve, 120))
    expect(frames[frames.length - 1]).toEqual([{ id: 'a', value: 10 }])
  })
})
