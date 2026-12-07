import { expect, it, vi } from 'vitest'
import { createFramePlayback } from '../utils/framePlayback'

it('supports manual start, pause, resume, replay, looping and cleanup', () => {
  vi.useFakeTimers()
  let index = 0
  const player = createFramePlayback(() => index, i => { index = i })
  try {
    player.configure(2, 100, false, false, true)
    vi.advanceTimersByTime(300)
    expect(index).toBe(0)
    player.toggle()
    vi.advanceTimersByTime(100)
    player.toggle()
    player.configure(2, 50, false, false, false)
    vi.advanceTimersByTime(200)
    expect(index).toBe(1)
    player.toggle()
    vi.advanceTimersByTime(50)
    expect(index).toBe(2)
    expect(player.playing$.value).toBe(false)
    player.configure(2, 50, true, true, false)
    expect(index).toBe(0)
    vi.advanceTimersByTime(150)
    expect(index).toBe(0)
    expect(player.playing$.value).toBe(true)
    player.destroy()
    expect(vi.getTimerCount()).toBe(0)
  } finally {
    vi.useRealTimers()
  }
})

it('preserves fractional progress and schedules only the remaining interval on resume', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] })
  let frame = 0
  const player = createFramePlayback(() => frame, i => { frame = i })
  try {
    player.configure(3, 100, false, true, true)
    vi.advanceTimersByTime(40)
    player.toggle()
    vi.advanceTimersByTime(200)
    expect(player.progress()).toBeCloseTo(0.4)
    player.toggle()
    vi.advanceTimersByTime(59)
    expect(frame).toBe(0)
    vi.advanceTimersByTime(1)
    expect(frame).toBe(1)
    expect(player.progress()).toBe(0)
  } finally {
    player.destroy()
    vi.useRealTimers()
  }
})
