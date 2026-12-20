'use client'

import type { ComponentProps } from 'react'
import { Item as DropdownMenuItem } from '@radix-ui/react-dropdown-menu'
import { Link } from '@/lib/i18n/navigation'
import { usePalette } from './usePalette'

export function ExampleLink({ href, menuItem, ...props }: ComponentProps<typeof Link> & { href: string; menuItem?: boolean }) {
  const { palette, mode, override, theme } = usePalette()
  const query = new URLSearchParams({ theme: palette.id })
  if (override) query.set('mode', override)
  const link = <Link {...props} style={{ ...props.style, ['--demo-chart-background' as string]: theme.colors[mode].background }} href={href + '?' + query} />
  return menuItem ? <DropdownMenuItem asChild>{link}</DropdownMenuItem> : link
}
