'use client'

import { useEffect, useState } from 'react'

export function GalleryNav({ modules }: { modules: { name: string; plugins: string[] }[] }) {
  const [active, setActive] = useState(modules[0]?.plugins[0])
  useEffect(() => {
    const sections = modules.flatMap(m => m.plugins).map(id => document.getElementById('plugin-' + id))
    function sync() {
      const offset = window.matchMedia('(min-width: 1024px)').matches ? 110 : 215
      let current = sections[0]
      for (const section of sections) {
        if (!section || section.getBoundingClientRect().top > offset) break
        current = section
      }
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) current = sections.at(-1) ?? null
      if (current) setActive(current.id.slice(7))
    }
    sync()
    window.addEventListener('scroll', sync, { passive: true })
    window.addEventListener('resize', sync)
    return () => { window.removeEventListener('scroll', sync); window.removeEventListener('resize', sync) }
  }, [modules])
  return <nav aria-label="Plugin modules" className="sticky top-16 z-30 max-h-28 overflow-auto border-b bg-background py-2 lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:border-0 lg:col-start-2 lg:row-start-1 lg:pl-3">
    {modules.map(m => <div key={m.name} className="mb-3">
      <a href={'#module-' + m.name} className="font-mono text-xs text-muted-foreground">{m.name}</a>
      {m.plugins.map(p => <a key={p} href={'#plugin-' + p} aria-current={p === active ? 'location' : undefined}
        className="block border-l-2 border-transparent py-0.5 pl-3 text-sm hover:text-brand aria-[current=location]:border-brand aria-[current=location]:font-semibold aria-[current=location]:text-brand">{p}</a>)}
    </div>)}
  </nav>
}
