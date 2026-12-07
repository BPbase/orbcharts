import * as d3 from 'd3'
import {
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  map,
  merge,
  of,
  shareReplay,
  skipWhile,
  startWith
} from 'rxjs'
import type { Observable } from 'rxjs'
import type {
  CanvasPointerEvent,
  ColorType,
  EventData,
  PluginInfo,
  Size,
  Theme
} from '@orbcharts/core'
import { registerCanvasPointerTarget } from '@orbcharts/core'
import type { GraphicStyles, Layout, Padding, PaddingParam, PaddingValue } from '../plugins/FlowPlot/types'

const D3_EASES: Record<string, (t: number) => number> = {
  easeBack: d3.easeBack,
  easeBackIn: d3.easeBackIn,
  easeBackInOut: d3.easeBackInOut,
  easeBackOut: d3.easeBackOut,
  easeBounce: d3.easeBounce,
  easeCircle: d3.easeCircle,
  easeCubic: d3.easeCubic,
  easeCubicIn: d3.easeCubicIn,
  easeCubicInOut: d3.easeCubicInOut,
  easeCubicOut: d3.easeCubicOut,
  easeExp: d3.easeExp,
  easeLinear: d3.easeLinear,
  easePoly: d3.easePoly,
  easeQuad: d3.easeQuad,
  easeSin: d3.easeSin
}

export function getD3Ease (name: string): (t: number) => number {
  return D3_EASES[name] ?? d3.easeCubic
}

let uniIdSeq = 0
export function createUniId (prefix: string): string {
  return `${prefix}-${++uniIdSeq}`
}

export function getThemeColor (colorType: ColorType, theme: Theme): string {
  const scheme = theme.colorScheme === 'dark'
    ? 'dark'
    : theme.colorScheme === 'light'
      ? 'light'
      : (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
  const palette = theme.colors[scheme]
  if (colorType === 'none') return 'none'
  if (colorType === 'data') return palette.data[0] ?? palette.primary
  return (palette as unknown as Record<string, string>)[colorType] ?? palette.primary
}

export function getDatumColor ({ colorType, datumColor, theme }: {
  colorType: ColorType
  datumColor: string
  theme: Theme
}): string {
  if (colorType === 'data') return datumColor
  return getThemeColor(colorType, theme)
}

export function resolveFontSizePx (theme: Theme): number {
  if (typeof theme.fontSize === 'number') return theme.fontSize
  const raw = String(theme.fontSize ?? '').trim().toLowerCase()
  const parsed = Number.parseFloat(raw)
  if (!Number.isFinite(parsed) || parsed <= 0) return 14
  if (raw.endsWith('rem') || raw.endsWith('em')) {
    const rootPx = typeof window !== 'undefined' && typeof document !== 'undefined'
      ? Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
      : 16
    return parsed * rootPx
  }
  return parsed
}

export function fontSizePxObservable (theme$: Observable<Theme>): Observable<number> {
  return theme$.pipe(
    map(resolveFontSizePx),
    distinctUntilChanged(),
    shareReplay(1)
  )
}

function resolvePaddingEdge (value: PaddingValue | undefined, total: number): number {
  if (typeof value === 'number') return value
  if (typeof value === 'string' && value.endsWith('%')) {
    const pct = Number.parseFloat(value)
    return Number.isFinite(pct) ? (pct / 100) * total : 0
  }
  return 0
}

export function resolvePadding (padding: PaddingParam | Padding, size: Size): Padding {
  return {
    top: resolvePaddingEdge(padding.top, size.height),
    right: resolvePaddingEdge(padding.right, size.width),
    bottom: resolvePaddingEdge(padding.bottom, size.height),
    left: resolvePaddingEdge(padding.left, size.width)
  }
}

export const PADDING_VALIDATOR_RULES = {
  top: {
    toBe: 'number | `${number}%`',
    test: (v: unknown) => typeof v === 'number' || (typeof v === 'string' && /^\d+(\.\d+)?%$/.test(v))
  },
  right: {
    toBe: 'number | `${number}%`',
    test: (v: unknown) => typeof v === 'number' || (typeof v === 'string' && /^\d+(\.\d+)?%$/.test(v))
  },
  bottom: {
    toBe: 'number | `${number}%`',
    test: (v: unknown) => typeof v === 'number' || (typeof v === 'string' && /^\d+(\.\d+)?%$/.test(v))
  },
  left: {
    toBe: 'number | `${number}%`',
    test: (v: unknown) => typeof v === 'number' || (typeof v === 'string' && /^\d+(\.\d+)?%$/.test(v))
  }
}

/** 讀取同圖表中其他 Plugin（如 Legend）佔用的邊緣留白，並與使用者 padding 取最大值 */
export function flowLayoutObservable ({
  size$,
  padding$,
  plugins$
}: {
  size$: Observable<Size>
  padding$: Observable<PaddingParam>
  plugins$: Observable<readonly PluginInfo[]>
}): Observable<Layout> {
  const occupiedPadding$ = plugins$.pipe(
    // plugins$ 初始為空。可見圖例都量完後才開始排版，後續變更直接更新。
    skipWhile(plugins => !plugins.length || plugins.some(plugin =>
      plugin.name === 'Legend' && plugin.shownLayers.includes('Legend') && !plugin.shared?.occupiedPadding
    )),
    map(plugins => {
      const occupied: Padding = { top: 0, right: 0, bottom: 0, left: 0 }
      for (const p of plugins) {
        const pad = (p.shared as { occupiedPadding?: Partial<Padding> } | undefined)?.occupiedPadding
        if (!pad) continue
        if (typeof pad.top === 'number') occupied.top = Math.max(occupied.top, pad.top)
        if (typeof pad.right === 'number') occupied.right = Math.max(occupied.right, pad.right)
        if (typeof pad.bottom === 'number') occupied.bottom = Math.max(occupied.bottom, pad.bottom)
        if (typeof pad.left === 'number') occupied.left = Math.max(occupied.left, pad.left)
      }
      return occupied
    })
  )

  return combineLatest({
    size: size$,
    userPadding: padding$,
    occupied: occupiedPadding$
  }).pipe(
    debounceTime(0),
    map(({ size, userPadding, occupied }) => {
      const resolved = resolvePadding(userPadding, size)
      const top = Math.max(resolved.top, occupied.top)
      const right = Math.max(resolved.right, occupied.right)
      const bottom = Math.max(resolved.bottom, occupied.bottom)
      const left = Math.max(resolved.left, occupied.left)
      return {
        width: Math.max(0, size.width - left - right),
        height: Math.max(0, size.height - top - bottom),
        left,
        top,
        right,
        bottom,
        rootWidth: size.width,
        rootHeight: size.height
      }
    }),
    distinctUntilChanged((a, b) =>
      a.width === b.width &&
      a.height === b.height &&
      a.left === b.left &&
      a.top === b.top &&
      a.right === b.right &&
      a.bottom === b.bottom
    ),
    shareReplay(1)
  )
}

/** 通用 highlight 資料流（與 plugin-basic 的 highlightObservable 語意一致） */
export function flowHighlightObservable<T extends { id: string, series: string, category?: string }> ({
  datumList$,
  styles$,
  event$
}: {
  datumList$: Observable<T[]>
  styles$: Observable<GraphicStyles>
  event$: Observable<EventData>
}): Observable<T[]> {
  const hoverEvent$ = merge(
    of<EventData | null>(null),
    event$
  ).pipe(
    startWith<EventData | null>(null)
  )

  return combineLatest({
    datumList: datumList$,
    styles: styles$,
    event: hoverEvent$
  }).pipe(
    map(({ datumList, styles, event }) => {
      const target = styles.highlightTarget
      if (target === 'none') return []

      const isActiveHover = event && (event.eventName === 'mouseover' || event.eventName === 'mousemove')
      if (!isActiveHover) {
        if (!styles.highlightDefault) return []
        return datumList.filter(d => d.id === styles.highlightDefault || d.series === styles.highlightDefault)
      }

      const evTarget = event.target as { id?: string, series?: string, category?: string } | undefined
      if (!evTarget) return []

      // Legend 事件一律依 series 高亮
      if (event.pluginName === 'Legend' || target === 'series') {
        if (!evTarget.series) return []
        return datumList.filter(d => d.series === evTarget.series)
      }

      if (target === 'category' && evTarget.category !== undefined) {
        return datumList.filter(d => d.category === evTarget.category)
      }

      // datum / group 預設比對 id
      if (evTarget.id) {
        return datumList.filter(d => d.id === evTarget.id)
      }
      return []
    }),
    shareReplay(1)
  )
}

export function getCanvasFont (canvas: HTMLCanvasElement, fontSizePx: number): string {
  try {
    const family = getComputedStyle(canvas).fontFamily || 'sans-serif'
    return `${fontSizePx}px ${family}`
  } catch {
    return `${fontSizePx}px sans-serif`
  }
}

/** 合併同一個 animation frame 內的多次重繪請求 */
export function createDrawScheduler (draw: () => void) {
  let rafId: number | null = null
  return {
    request () {
      if (rafId !== null) return
      rafId = requestAnimationFrame(() => {
        rafId = null
        draw()
      })
    },
    stop () {
      if (rafId !== null) {
        cancelAnimationFrame(rafId)
        rafId = null
      }
    }
  }
}

export type CanvasHoverEventName = 'mouseover' | 'mousemove' | 'mouseout' | 'click'

/** 透過 core 的 registerCanvasPointerTarget 處理 canvas 滑鼠事件（避免遮擋其他 Layer） */
export function bindCanvasHoverEvents<T> ({
  canvas,
  hitTest,
  isSameTarget,
  emit
}: {
  canvas: HTMLCanvasElement
  hitTest: (x: number, y: number) => T | null | undefined
  isSameTarget?: (a: T, b: T) => boolean
  emit: (eventName: CanvasHoverEventName, target: T, event: MouseEvent) => void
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
    onPointerEvent
  })

  return {
    getHovered: () => hovered,
    destroy: () => {
      unregister()
      hovered = null
    }
  }
}
