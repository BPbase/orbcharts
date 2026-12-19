'use client'

import { useEffect, useRef, useState, type MouseEvent, type RefObject } from 'react'
import { cn } from '@/lib/utils'

interface Props {
  modules: { name: string; plugins: string[] }[]
  /**
   * 區塊所在的捲動容器。省略時追蹤 window 捲動，並以錨點連結跳轉（展示頁）；
   * 指定時追蹤容器捲動，點擊連結只捲動容器、不改變網址（遊樂場的範例選單）。
   */
  scrollContainer?: RefObject<HTMLElement | null>
  /**
   * responsive：手機版為橫向導覽列，lg 以上改為右側直向清單（展示頁）。
   * horizontal：一律為橫向導覽列。
   */
  layout?: 'responsive' | 'horizontal'
  /** 區塊 id 前綴，區塊 id 為 `${idPrefix}module-<name>` 與 `${idPrefix}plugin-<name>` */
  idPrefix?: string
  className?: string
}

/** 外層區塊的 id 與屬性，展示頁與範例選單共用，與 GalleryNav 的錨點對應 */
export function galleryModuleId(name: string, idPrefix = '') {
  return `${idPrefix}module-${name}`
}
export function galleryPluginId(plugin: string, idPrefix = '') {
  return `${idPrefix}plugin-${plugin}`
}

export function GalleryNav({ modules, scrollContainer, layout = 'responsive', idPrefix = '', className }: Props) {
  const navRef = useRef<HTMLElement>(null)
  const [active, setActive] = useState(modules[0]?.plugins[0])
  useEffect(() => {
    const container = scrollContainer?.current ?? null
    if (scrollContainer && !container) return
    const root: ParentNode = container ?? document
    const plugins = modules.flatMap(m => m.plugins)
    const sections = plugins.map(p => root.querySelector<HTMLElement>('#' + CSS.escape(galleryPluginId(p, idPrefix))))
    const viewportTop = () => container ? container.getBoundingClientRect().top : 0
    let offset = 0
    function updateOffset() {
      const first = sections[0]
      if (first) {
        const headingHeight = first.querySelector('h2, h3')?.getBoundingClientRect().height ?? 0
        offset = parseFloat(getComputedStyle(first).scrollMarginTop) + headingHeight / 2
      }
      sync()
    }
    function sync() {
      const top = viewportTop()
      let current = 0
      sections.forEach((section, i) => {
        if (section && section.getBoundingClientRect().top - top <= offset) current = i
      })
      // 捲到底時最後幾個區塊頂端到不了判定線，直接選最後一個；未捲動時（含內容尚未限高）不套用
      const atBottom = container
        ? container.scrollTop > 0 && container.scrollTop + container.clientHeight >= container.scrollHeight - 2
        : window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2
      if (atBottom) current = sections.length - 1
      if (plugins[current]) setActive(plugins[current])
    }
    updateOffset()
    const target: HTMLElement | Window = container ?? window
    target.addEventListener('scroll', sync, { passive: true })
    window.addEventListener('resize', updateOffset)
    // 容器（如下拉選單）掛載後才確定高度，尺寸改變時重新判定
    const resize = container ? new ResizeObserver(updateOffset) : null
    if (container) resize?.observe(container)
    return () => { target.removeEventListener('scroll', sync); window.removeEventListener('resize', updateOffset); resize?.disconnect() }
  }, [modules, scrollContainer, idPrefix])
  useEffect(() => {
    const nav = navRef.current
    const link = nav?.querySelector<HTMLAnchorElement>('a[aria-current="location"]')
    if (!nav || !link) return

    const reveal = () => {
      if (getComputedStyle(nav).display !== 'flex' || nav.scrollWidth <= nav.clientWidth) return
      const bounds = nav.getBoundingClientRect()
      const item = link.getBoundingClientRect()
      if (item.left < bounds.left || item.right > bounds.right) {
        nav.scrollBy({ left: (item.left + item.right - bounds.left - bounds.right) / 2 })
      }
    }

    reveal()
    const resize = new ResizeObserver(reveal)
    resize.observe(nav)
    return () => resize.disconnect()
  }, [active])

  /** 容器模式：只捲動容器（依區塊的 scroll-margin-top 對齊），不改變網址 hash */
  function scrollWithinContainer(event: MouseEvent<HTMLAnchorElement>, id: string) {
    const container = scrollContainer?.current
    if (!container) return
    const section = container.querySelector<HTMLElement>('#' + CSS.escape(id))
    if (!section) return
    event.preventDefault()
    const margin = parseFloat(getComputedStyle(section).scrollMarginTop) || 0
    const top = container.scrollTop + section.getBoundingClientRect().top - container.getBoundingClientRect().top - margin
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    container.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' })
  }

  const responsive = layout === 'responsive'
  return <nav ref={navRef} aria-label="Plugin modules"
    className={cn(
      'flex h-12 shrink-0 items-center gap-4 overflow-x-auto whitespace-nowrap border-b bg-background motion-safe:scroll-smooth',
      responsive && 'sticky top-16 z-30 lg:top-20 lg:col-start-2 lg:row-start-1 lg:block lg:h-auto lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto lg:border-0 lg:py-2 lg:pl-3',
      className,
    )}>
    {modules.map(m => {
      const moduleId = galleryModuleId(m.name, idPrefix)
      return <div key={m.name} className={cn('flex shrink-0 items-center gap-1', responsive && 'lg:mb-3 lg:block')}>
        <a href={'#' + moduleId} onClick={e => scrollWithinContainer(e, moduleId)} className="pr-2 font-mono text-xs text-muted-foreground">{m.name}</a>
        {m.plugins.map(p => {
          const pluginId = galleryPluginId(p, idPrefix)
          return <a key={p} href={'#' + pluginId} onClick={e => scrollWithinContainer(e, pluginId)} aria-current={p === active ? 'location' : undefined}
            className={cn('block border-b-2 border-transparent px-2 py-2 text-sm hover:text-brand aria-[current=location]:border-brand aria-[current=location]:font-semibold aria-[current=location]:text-brand', responsive && 'lg:border-b-0 lg:border-l-2 lg:py-0.5 lg:pl-3')}>{p}</a>
        })}
      </div>
    })}
  </nav>
}
