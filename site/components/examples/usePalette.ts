'use client'

import { useMemo } from 'react'
import { useSearchParams } from 'next/navigation'
import * as presets from '@orbcharts/theme-basic'
import catalog from '@/lib/examples/demo-palettes'
import { useAppearance } from '@/components/layout/useAppearance'
import type { ColorMode } from '@/lib/appearance'

export function usePalette() {
  const params = useSearchParams()
  const { mode: siteMode, ready } = useAppearance()
  const palette = catalog.themes.find(p => p.id === params.get('theme')) ?? catalog.themes[0]
  const value = params.get('mode')
  const override = value === 'dark' || value === 'light' ? value : null
  const mode = override ?? siteMode
  const theme = useMemo(() => ({ ...presets[palette.id], colorScheme: mode }), [palette, mode])

  // 換色盤與開啟範例都保留繼承關係，只有圖表的明暗按鈕會指定 mode。
  function select(id: string, appearance: ColorMode | null = override) {
    const url = new URL(window.location.href)
    url.searchParams.set('theme', id)
    if (appearance) url.searchParams.set('mode', appearance)
    else url.searchParams.delete('mode')
    window.history.replaceState(null, '', url)
  }
  return { palette, mode, override, theme, select, ready } as const
}
