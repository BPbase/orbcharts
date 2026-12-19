'use client'

import { useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { ChevronDown } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ExampleCard } from '@/components/examples/ExampleCard'
import { GalleryNav, galleryModuleId, galleryPluginId } from '@/components/examples/GalleryNav'
import { groupExamplesByModule } from '@/lib/examples/registry'

const ID_PREFIX = 'example-switcher-'

interface Props {
  currentId: string
  /** 已翻譯的當前範例標題（按鈕顯示用） */
  currentTitle: string
}

/**
 * 範例切換選單 — Header 按鈕開啟 DropdownMenu，
 * 內容為依 Plugin 分組的緊湊卡片（與展示頁共用 ExampleCard），
 * 頂端為與展示頁手機版相同的橫向 Plugin 導覽列（GalleryNav）。
 * 導覽列已標示 module 與目前的 Plugin，清單內只保留隨內容捲動的 Plugin 小標題，避免頂端疊出多層標題。
 * 每次打開時，把目前範例那一列捲到清單頂端（在該組第一列時改對齊該組小標題）。
 */
export function ExampleSwitcher({ currentId, currentTitle }: Props) {
  const t = useTranslations('Playground')
  const tDemo = useTranslations('Demo')
  const [open, setOpen] = useState(false)
  const modules = groupExamplesByModule()
  const navModules = modules.map(m => ({ name: m.name, plugins: m.groups.map(g => g.plugin) }))
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    // 等 Portal 內容掛載並完成版面後再捲動；用 offsetTop 計算，不受開啟動畫的 scale 影響
    const frame = requestAnimationFrame(() => {
      const list = listRef.current
      const card = list?.querySelector<HTMLElement>('[aria-current="true"]')
      if (!list || !card) return
      // 卡片在該組第一列時改對齊該組小標題，避免標題被捲走、頂端露出上一組卡片的邊緣
      const section = card.closest<HTMLElement>('section[id]')
      const firstCard = section?.querySelector<HTMLElement>('a[href]')
      const target = section && firstCard && firstCard.offsetTop === card.offsetTop ? section : card
      list.scrollTop = target.offsetTop - parseFloat(getComputedStyle(list).paddingTop)
    })
    return () => cancelAnimationFrame(frame)
  }, [open, currentId])

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        className="inline-flex min-w-0 items-center gap-2 rounded-md border bg-background px-3 py-1.5 text-sm font-semibold hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        aria-label={t('selectExample')}
      >
        <span className="truncate">{currentTitle}</span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="flex max-h-[min(80dvh,var(--radix-dropdown-menu-content-available-height))] w-[min(70rem,94vw)] flex-col gap-0 p-0">
        <GalleryNav modules={navModules} layout="horizontal" scrollContainer={listRef} idPrefix={ID_PREFIX} className="bg-popover px-5" />
        <div ref={listRef} className="relative min-h-0 flex-1 space-y-6 overflow-y-auto px-5 pt-4 pb-5">
          {modules.map(module => <section key={module.name} id={galleryModuleId(module.name, ID_PREFIX)} aria-label={module.name} className="space-y-6">
            {module.groups.map(({ plugin, examples, dataFormats }) => (
            <section key={plugin} id={galleryPluginId(plugin, ID_PREFIX)} aria-label={plugin} className="scroll-mt-4">
              <div className="mb-2 flex items-baseline gap-2">
                <h3 className="text-sm font-bold">{plugin}</h3>
                <span className="font-mono text-xs text-muted-foreground">
                  {dataFormats.join(' / ')}
                </span>
              </div>
              {/* 點擊卡片（Link 導航）後關閉 DropdownMenu */}
              <div
                className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
                onClick={() => setOpen(false)}
              >
                {examples.map((spec) => {
                  const title = tDemo(`Examples.${spec.titleKey}`)
                  return (
                    <ExampleCard
                      key={spec.id}
                      spec={spec}
                      title={title}
                      openLabel={tDemo('openInPlayground', { title })}
                      variant="compact"
                      selected={spec.id === currentId}
                    />
                  )
                })}
              </div>
            </section>
            ))}
          </section>)}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
