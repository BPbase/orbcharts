import { pageMetadata } from '@/lib/seo'
import { Suspense } from 'react'
import { GalleryNav } from '@/components/examples/GalleryNav'
import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { groupExamplesByModule } from '@/lib/examples/registry'
import { ExampleCard } from '@/components/examples/ExampleCard'
import { DemoThemes } from '@/components/examples/DemoThemes'

interface Props {
  params: Promise<{ locale: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'Demo' })
  return pageMetadata(locale, '/demo', t('title'), t('description'))
}

export default async function DemoPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('Demo')

  const modules = groupExamplesByModule()
  return (
    // 寬度與 SiteHeader 的 container 一致（max-w-site + px-4 md:px-6）
    <div className="w-full max-w-site mx-auto px-4 md:px-6 py-16">
      <div className="max-w-2xl space-y-4">
        <h1 className="text-4xl font-bold tracking-tight">{t('title')}</h1>
        <p className="text-lg text-muted-foreground">{t('description')}</p>
      </div>

      <Suspense><DemoThemes>
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_12rem] lg:gap-6">
          <GalleryNav modules={modules.map(m => ({ name: m.name, plugins: m.groups.map(g => g.plugin) }))} />
          <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          {modules.map(m => <section key={m.name} id={'module-' + m.name} className="mb-12 scroll-mt-28 lg:scroll-mt-16">
            <div className="sticky top-28 z-20 h-7 bg-background pt-1 font-mono text-xs text-muted-foreground lg:top-16">@orbcharts/{m.name}</div>
              {m.groups.map(({ plugin, examples, dataFormats }) => (
                <section key={plugin} id={`plugin-${plugin}`} className="mb-10 scroll-mt-[8.75rem] lg:scroll-mt-24">
                  <div className="sticky top-[8.75rem] z-10 flex flex-wrap items-baseline bg-background py-1 lg:top-[5.75rem] gap-x-3 gap-y-1">
                    <h2 className="text-xl font-bold tracking-tight">
                      {plugin}
                    </h2>
                    <span className="rounded-full border bg-muted/50 px-2.5 py-0.5 font-mono text-xs text-muted-foreground">
                      {dataFormats.join(' / ')}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">{t(`Plugins.${plugin}`)}</p>
                  {/* 欄數以約 240–300px 的卡片寬度為準（≥1800px 的 6 欄約 240–259px），
                      lg 以上卡片區需扣掉右側 12rem 的 Plugin 導覽 */}
                  <div className="mt-6 grid gap-5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 min-[112.5rem]:grid-cols-6">
                    {examples.map((spec) => {
                      const title = t(`Examples.${spec.titleKey}`)
                      return (
                        <ExampleCard
                          key={spec.id}
                          spec={spec}
                          title={title}
                          openLabel={t('openInPlayground', { title })}
                        />
                      )
                    })}
                  </div>
                </section>
              ))}
          </section>)}
          </div>
        </div>
      </DemoThemes></Suspense>
    </div>
  )
}
