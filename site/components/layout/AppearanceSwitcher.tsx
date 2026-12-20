'use client'

import { Monitor, Moon, Sun } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { selectAppearance, useAppearance } from './useAppearance'

const icons = { light: Sun, dark: Moon, auto: Monitor }

export function AppearanceSwitcher() {
  const t = useTranslations('AppearanceSwitcher')
  const { preference } = useAppearance()
  const Icon = icons[preference]
  const label = `${t('label')} · ${t(preference)}`

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-foreground"
          aria-label={label} title={label}>
          <Icon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup value={preference}>
          {(['light', 'dark', 'auto'] as const).map(value => {
            const ItemIcon = icons[value]
            return (
              <DropdownMenuRadioItem key={value} value={value} onSelect={() => selectAppearance(value)}>
                <ItemIcon />{t(value)}
              </DropdownMenuRadioItem>
            )
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
