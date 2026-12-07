'use client'

import { useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import { useRouter } from '@/lib/i18n/navigation'
import { defaultExample, getExampleById } from '@/lib/examples/registry'
import { PlaygroundShell } from './PlaygroundShell'

export function PlaygroundEntry() {
  const params = useSearchParams()
  const router = useRouter()
  const legacyExample = getExampleById(params.get('example') ?? '')
  useEffect(() => {
    if (!legacyExample) return
    const url = new URL(window.location.href)
    url.searchParams.delete('example')
    router.replace('/playground/' + legacyExample.id + url.search + url.hash)
  }, [legacyExample, router])
  return legacyExample ? null : <PlaygroundShell exampleId={defaultExample.id} />
}
