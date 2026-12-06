import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { HomeDataProvider } from '@/components/home/HomeData'
import { CompanyTable } from '@/components/home/CompanyTable'
import { HomeHero } from '@/components/home/HomeHero'
import { QuickDemoSection } from '@/components/home/QuickDemoSection'
import { CtaSection } from '@/components/home/CtaSection'

interface Props {
  params: Promise<{ locale: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'Home' })
  return {
    title: t('title'),
    description: `${t('subtitle')} — ${t('description')}`,
  }
}

export default async function HomePage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'OrbCharts',
    applicationCategory: 'DeveloperApplication',
    operatingSystem: 'Web',
    url: 'https://bpbase.github.io/orbcharts',
    softwareVersion: '4.1.1',
    offers: { '@type': 'Offer', price: '0' },
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <HomeHero />
      <HomeDataProvider key={locale}><div data-demo-grid className="mx-auto grid w-full max-w-site gap-6 px-4 pt-8 md:px-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-10 lg:px-8">
        <CompanyTable />
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          <QuickDemoSection />
          <QuickDemoSection kind="encoding" />
          <QuickDemoSection kind="motion" />
        </div>
      </div></HomeDataProvider>
      <CtaSection />
    </>
  )
}
