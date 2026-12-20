'use client'

import { useSyncExternalStore } from 'react'
import { APPEARANCE_KEY, DARK_QUERY, type Appearance, type ColorMode } from '@/lib/appearance'

type Snapshot = { preference: Appearance; mode: ColorMode }
const initial: Snapshot = { preference: 'light', mode: 'light' }
let current: Snapshot | null = null
const listeners = new Set<() => void>()

function update(preference: Appearance) {
  const mode = preference === 'auto'
    ? window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light'
    : preference
  document.documentElement.classList.toggle('dark', mode === 'dark')
  if (current?.preference === preference && current.mode === mode) return
  current = { preference, mode }
  listeners.forEach(notify => notify())
}

function restore() {
  try {
    const saved = localStorage.getItem(APPEARANCE_KEY)
    update(saved === 'auto' || saved === 'dark' ? saved : 'light')
  } catch {
    // 無法存取 localStorage 時保留此分頁的選擇。
    update(current?.preference ?? 'light')
  }
}

function onStorage(event: StorageEvent) {
  if (event.key === APPEARANCE_KEY || event.key === null) restore()
}

function onSystemChange() {
  if (current?.preference === 'auto') update('auto')
}

function subscribe(notify: () => void) {
  if (!listeners.size) {
    restore()
    window.addEventListener('storage', onStorage)
    window.matchMedia(DARK_QUERY).addEventListener('change', onSystemChange)
  }
  listeners.add(notify)
  return () => {
    listeners.delete(notify)
    if (!listeners.size) {
      window.removeEventListener('storage', onStorage)
      window.matchMedia(DARK_QUERY).removeEventListener('change', onSystemChange)
    }
  }
}

export function selectAppearance(preference: Appearance) {
  // 僅手動選取才解除圖表覆寫，包含再次選取同一選項。
  const url = new URL(window.location.href)
  if (url.searchParams.has('mode')) {
    url.searchParams.delete('mode')
    window.history.replaceState(null, '', url)
  }
  try {
    localStorage.setItem(APPEARANCE_KEY, preference)
  } catch {
    // 儲存失敗仍可在此分頁切換。
  }
  update(preference)
}

export function useAppearance() {
  const snapshot = useSyncExternalStore(subscribe, () => current, () => null)
  return { ...(snapshot ?? initial), ready: snapshot !== null }
}
