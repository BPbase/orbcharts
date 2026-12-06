import { BehaviorSubject } from 'rxjs'
import { select } from 'd3'
import type { Theme } from '@orbcharts/core'
import { getColor } from './orbchartsUtils'

export function createFramePlayback(index: () => number, move: (index: number) => void) {
  const playing$ = new BehaviorSubject(false)
  let timer: ReturnType<typeof setTimeout> | undefined
  let last = -1
  let interval = 1000
  let loop = false
  let autoplay: boolean | undefined

  let elapsed = 0
  let started = 0
  function progress() {
    const active = playing$.value ? performance.now() - started : 0
    return Math.min(1, (elapsed + active) / interval)
  }
  function stop() {
    elapsed = progress() * interval
    clearTimeout(timer)
    if (playing$.value) playing$.next(false)
  }
  function schedule() {
    timer = setTimeout(() => {
      elapsed = 0
      started = performance.now()
      const next = index() >= last ? 0 : index() + 1
      move(next)
      if (next === last && !loop) stop()
      else schedule()
    }, Math.max(0, interval - elapsed))
  }
  function start() {
    if (last < 1) return
    if (index() >= last) {
      elapsed = 0
      move(0)
    }
    started = performance.now()
    playing$.next(true)
    schedule()
  }
  return {
    playing$, progress,
    configure(end: number, ms: number, repeat: boolean, auto: boolean, reset: boolean) {
      const restart = reset || auto !== autoplay || (last < 1 && end >= 1)
      const play = restart ? auto : playing$.value
      const reschedule = restart || ms !== interval || end < 1
      last = end
      loop = repeat
      autoplay = auto
      if (reschedule) {
        stop()
        elapsed = restart ? 0 : elapsed * ms / interval
        interval = ms
        if (play) start()
      }
    },
    toggle() { if (playing$.value) stop(); else start() },
    destroy() { stop(); playing$.complete() },
  }
}

export function createPlaybackButton(svgG: SVGGElement, toggle: () => void) {
  const button = select(svgG).append('g').attr('role', 'button').attr('tabindex', 0)
    .attr('pointer-events', 'all').style('cursor', 'pointer')
    .on('click', toggle).on('keydown', (event: KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        toggle()
      }
    })
  const rect = button.append('rect').attr('width', 30).attr('height', 28).attr('rx', 4)
  const icon = button.append('path').attr('pointer-events', 'none')
  return {
    render(x: number, y: number, theme: Theme, locale: string, visible: boolean, playing: boolean) {
      const zh = locale.startsWith('zh')
      button.attr('transform', `translate(${x},${y})`).attr('display', visible ? null : 'none')
        .attr('aria-label', playing ? (zh ? '暫停' : 'Pause') : (zh ? '播放' : 'Play'))
      rect.attr('fill', getColor('background', theme)).attr('stroke', getColor('secondary', theme))
      icon.attr('fill', getColor('primary', theme)).attr('d', playing ? 'M9,7h4v14H9z M17,7h4v14h-4z' : 'M11,7L22,14L11,21Z')
    },
    remove() { button.remove() },
  }
}
