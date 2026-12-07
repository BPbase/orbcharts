'use client'

import { useMemo } from 'react'
import { useSearchParams } from 'next/navigation'
import * as presets from '@orbcharts/theme-basic'
import catalog from '@/lib/examples/demo-palettes'

export function usePalette() {
  const params = useSearchParams()
  const palette = catalog.themes.find(p => p.id === params.get('theme')) ?? catalog.themes[0]
  const mode = params.get('mode') === 'dark' ? 'dark' : 'light'
  const theme = useMemo(() => ({ ...presets[palette.id], colorScheme: mode } as const), [palette, mode])
  function select(id: string, appearance: string) {
    const url = new URL(window.location.href)
    url.searchParams.set('theme', id)
    url.searchParams.set('mode', appearance)
    window.history.replaceState(null, '', url)
  }
  return { palette, mode, theme, select } as const
}
