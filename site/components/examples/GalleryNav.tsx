'use client'

import { useEffect, useRef, useState } from 'react'

export function GalleryNav({ modules }: { modules: { name: string; plugins: string[] }[] }) {
  const navRef = useRef<HTMLElement>(null)
  const [active, setActive] = useState(modules[0]?.plugins[0])
  useEffect(() => {
    const sections = modules.flatMap(m => m.plugins).map(id => document.getElementById('plugin-' + id))
    let offset = 0
    function updateOffset() {
      const first = sections[0]
      if (first) {
        const headingHeight = first.querySelector('h2')?.getBoundingClientRect().height ?? 0
        offset = parseFloat(getComputedStyle(first).scrollMarginTop) + headingHeight / 2
      }
      sync()
    }
    function sync() {
      let current = sections[0]
      for (const section of sections) {
        if (!section || section.getBoundingClientRect().top > offset) break
        current = section
      }
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) current = sections.at(-1) ?? null
      if (current) setActive(current.id.slice(7))
    }
    updateOffset()
    window.addEventListener('scroll', sync, { passive: true })
    window.addEventListener('resize', updateOffset)
    return () => { window.removeEventListener('scroll', sync); window.removeEventListener('resize', updateOffset) }
  }, [modules])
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

  return <nav ref={navRef} aria-label="Plugin modules"
    className="sticky top-16 z-30 flex h-12 items-center gap-4 overflow-x-auto whitespace-nowrap border-b bg-background motion-safe:scroll-smooth lg:top-20 lg:col-start-2 lg:row-start-1 lg:block lg:h-auto lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto lg:border-0 lg:py-2 lg:pl-3">
    {modules.map(m => <div key={m.name} className="flex shrink-0 items-center gap-1 lg:mb-3 lg:block">
      <a href={'#module-' + m.name} className="pr-2 font-mono text-xs text-muted-foreground">{m.name}</a>
      {m.plugins.map(p => <a key={p} href={'#plugin-' + p} aria-current={p === active ? 'location' : undefined}
        className="block border-b-2 border-transparent px-2 py-2 text-sm hover:text-brand aria-[current=location]:border-brand aria-[current=location]:font-semibold aria-[current=location]:text-brand lg:border-b-0 lg:border-l-2 lg:py-0.5 lg:pl-3">{p}</a>)}
    </div>)}
  </nav>
}
