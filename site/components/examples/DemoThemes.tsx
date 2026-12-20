'use client'

import { type ReactNode, type CSSProperties } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { ChevronDown, Moon, Sun } from 'lucide-react'
import * as presets from '@orbcharts/theme-basic'
import { usePalette } from './usePalette'
import catalog from '@/lib/examples/demo-palettes'
import { Link } from '@/lib/i18n/navigation'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { DemoThemeContext } from './DemoThemeContext'

function Swatches({ colors, compactOnMobile = false }: { colors: readonly string[], compactOnMobile?: boolean }) {
  return <span aria-hidden="true" className={'flex shrink-0 gap-0.5' + (compactOnMobile ? ' max-lg:[&>i:nth-child(n+3)]:hidden' : '')}>
    {colors.slice(0, 6).map(color =>
      <i key={color} className="size-3 rounded-xs" style={{ backgroundColor: color }} />
    )}
  </span>
}

export function PaletteControls({ compactOnMobile = false }: { compactOnMobile?: boolean }) {
  const t = useTranslations('Demo.palette')
  const locale = useLocale() === 'en' ? 'en' : 'zh'
  const { palette, mode, theme, select } = usePalette()
  const displayName = (p: (typeof catalog.themes)[number]) => locale === 'zh' ? `${p.name} ${p.zh}` : p.name

  return (
    <div className={'flex items-center gap-1 whitespace-nowrap sm:gap-2 ' + (compactOnMobile ? 'shrink-0' : 'flex-wrap')}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" aria-label={`${t('label')} · ${displayName(palette)}`}>
                <span className={compactOnMobile ? 'max-lg:sr-only' : undefined}>{displayName(palette)}</span>
                <Swatches colors={theme.colors[mode].data} compactOnMobile={compactOnMobile} /><ChevronDown />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-96 max-w-[calc(100vw-2rem)]">
              <DropdownMenuRadioGroup value={palette.id} onValueChange={id => select(id)}>
                {Object.entries(catalog.groups).map(([group, label]) => (
                  <div key={group} role="group" aria-label={label[locale]}>
                    <DropdownMenuLabel className="text-xs text-muted-foreground">{label[locale]}</DropdownMenuLabel>
                    {catalog.themes.filter(p => p.group === group).map(p =>
                      <DropdownMenuRadioItem key={p.name} value={p.id} textValue={displayName(p)}>
                        <div className="w-full space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <strong className="font-medium">{displayName(p)}</strong>
                            <span className="rounded-sm p-1" style={{ backgroundColor: presets[p.id].colors[mode].background }}>
                              <Swatches colors={presets[p.id].colors[mode].data} />
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground">{locale === 'zh' ? p.description : p.descriptionEn}</p>
                        </div>
                      </DropdownMenuRadioItem>
                    )}
                  </div>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <div role="group" aria-label={t('mode')} className="flex gap-1">
            {(['light', 'dark'] as const).map(m =>
              <Button key={m} size="sm" variant={compactOnMobile ? 'toggle' : m === mode ? 'default' : 'outline'}
                aria-pressed={m === mode} onClick={() => select(palette.id, m)}>
                {m === 'light' ? <Sun /> : <Moon />}
                <span className={compactOnMobile ? 'max-lg:sr-only' : undefined}>{t(m)}</span>
              </Button>
            )}
          </div>
    </div>
  )
}

export function DemoThemes({ children }: { children: ReactNode }) {
  const { palette, mode, theme } = usePalette()
  const background = theme.colors[mode].background
  const t = useTranslations('Demo.palette')
  const locale = useLocale()
  return (
    <DemoThemeContext.Provider value={theme}>
      <div className="mt-6 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <PaletteControls />
          <Link className="text-sm underline underline-offset-4" href="/docs/guides/theming#palette-catalog">{t('catalog')}</Link>
        </div>
        <div role="group" aria-label={t('swatches')} className="flex w-fit max-w-full flex-wrap gap-1 rounded p-1.5" style={{ backgroundColor: background }}>
          {theme.colors[mode].data.map((color, i) =>
            <span key={i} role="img" aria-label={`${i + 1} · ${color}`} title={`${i + 1} · ${color}`}
              className="h-4 w-5 rounded-xs" style={{ backgroundColor: color }} />
          )}
        </div>
        {mode === 'dark' && <p className="text-sm text-muted-foreground">{locale === 'zh' ? palette.night : palette.nightEn}</p>}
      </div>
      <div className="mt-12 space-y-16" style={{ '--demo-chart-background': background } as CSSProperties}>{children}</div>
    </DemoThemeContext.Provider>
  )
}
