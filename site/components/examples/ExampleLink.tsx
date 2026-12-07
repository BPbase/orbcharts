'use client'

import type { ComponentProps } from 'react'
import { Item as DropdownMenuItem } from '@radix-ui/react-dropdown-menu'
import { Link } from '@/lib/i18n/navigation'
import { usePalette } from './usePalette'

export function ExampleLink({ href, menuItem, ...props }: ComponentProps<typeof Link> & { href: string; menuItem?: boolean }) {
  const { palette, mode, theme } = usePalette()
  const link = <Link {...props} style={{ ...props.style, ['--demo-chart-background' as string]: theme.colors[mode].background }} href={href + '?theme=' + palette.id + '&mode=' + mode} />
  return menuItem ? <DropdownMenuItem asChild>{link}</DropdownMenuItem> : link
}
