import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { PlaygroundShell } from '@/components/playground/PlaygroundShell'
import { exampleRegistry, getExampleById } from '@/lib/examples/registry'
import { pageMetadata } from '@/lib/seo'

type Props = { params: Promise<{ locale: string; id: string }> }

export function generateStaticParams() {
  return exampleRegistry.map(({ id }) => ({ id }))
}

async function exampleTitle(locale: string, id: string) {
  const spec = getExampleById(id)
  if (!spec) notFound()
  const t = await getTranslations({ locale, namespace: 'Demo.Examples' })
  return t(spec.titleKey)
}

export async function generateMetadata({ params }: Props) {
  const { locale, id } = await params
  return pageMetadata(locale, '/playground/' + id, await exampleTitle(locale, id))
}

export default async function ExamplePage({ params }: Props) {
  const { locale, id } = await params
  setRequestLocale(locale)
  return <>
    <h1 className="sr-only">{await exampleTitle(locale, id)}</h1>
    <Suspense fallback={null}><PlaygroundShell exampleId={id} /></Suspense>
  </>
}
