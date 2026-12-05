import { Suspense } from 'react'
import { GalleryNav } from '@/components/examples/GalleryNav'
import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { groupExamplesByPlugin } from '@/lib/examples/registry'
import { ExampleCard } from '@/components/examples/ExampleCard'
import { DemoThemes } from '@/components/examples/DemoThemes'

interface Props {
  params: Promise<{ locale: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'Demo' })
  return { title: t('title'), description: t('description') }
}

export default async function DemoPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('Demo')

  const groups = groupExamplesByPlugin()

  const special: Record<string, string> = { ScatterPlotWithHexbin: 'density', FlowPlot: 'flow', SetPlot: 'set', WordCloudPlot: 'wordcloud' }
  const modules = Array.from(new Set(groups.map(g => special[g.plugin] ?? 'basic'))).map(key => ({
    name: 'plugin-' + key, groups: groups.filter(g => (special[g.plugin] ?? 'basic') === key)
  }))
  return (
    // 寬度與 SiteHeader 的 container 一致（max-w-screen-2xl + px-4 md:px-6）
    <div className="container max-w-screen-2xl mx-auto px-4 md:px-6 py-16">
      <div className="max-w-2xl space-y-4">
        <h1 className="text-4xl font-bold tracking-tight">{t('title')}</h1>
        <p className="text-lg text-muted-foreground">{t('description')}</p>
      </div>

      <Suspense><DemoThemes>
        <div className="lg:grid lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-6">
          <GalleryNav modules={modules.map(m => ({ name: m.name, plugins: m.groups.map(g => g.plugin) }))} />
          <div className="min-w-0">
          {modules.map(m => <section key={m.name} id={'module-' + m.name} className="mb-12 scroll-mt-48 lg:scroll-mt-16">
            <div className="sticky top-44 z-20 h-7 bg-background pt-1 font-mono text-xs text-muted-foreground lg:top-16">@orbcharts/{m.name}</div>
              {m.groups.map(({ plugin, examples, dataFormats }) => (
                <section key={plugin} id={`plugin-${plugin}`} className="mb-10 scroll-mt-52 lg:scroll-mt-24">
                  <div className="sticky top-[12.75rem] z-10 flex flex-wrap items-baseline bg-background py-1 lg:top-[5.75rem] gap-x-3 gap-y-1">
                    <h2 className="text-xl font-bold tracking-tight">
                      {plugin}
                    </h2>
                    <span className="rounded-full border bg-muted/50 px-2.5 py-0.5 font-mono text-xs text-muted-foreground">
                      {dataFormats.join(' / ')}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">{t(`Plugins.${plugin}`)}</p>
                  <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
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
