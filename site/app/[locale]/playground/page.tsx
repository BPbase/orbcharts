import { pageMetadata } from '@/lib/seo'
import type { Metadata } from 'next'
import { Suspense } from 'react'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { PlaygroundEntry } from '@/components/playground/PlaygroundEntry'

interface Props {
  params: Promise<{ locale: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'Playground' })
  return pageMetadata(locale, '/playground', t('title'), t('description'))
}

export default async function PlaygroundPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('Playground')

  return (
    <>
      <h1 className="sr-only">{t('title')}</h1>
      {/* PlaygroundEntry 使用 useSearchParams（?example=<id>），需 Suspense 邊界以維持 SSG */}
      <Suspense fallback={null}>
        <PlaygroundEntry />
      </Suspense>
    </>
  )
}
