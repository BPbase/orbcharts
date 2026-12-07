import { getTranslations } from 'next-intl/server'
import { Reveal } from './Reveal'
import { QuickDemo } from './QuickDemo'

import { ChangingDemo } from './ChangingDemo'

export async function QuickDemoSection({ kind = 'QuickDemo' }: { kind?: 'QuickDemo' | 'encoding' | 'motion' }) {
  const t = await getTranslations(`Home.${kind}`)

  return (
    <section aria-labelledby={`demo-${kind}`} className="pb-16 sm:pb-24 lg:pt-12">
      <Reveal>
        <h2 id={`demo-${kind}`} className="text-balance text-3xl font-bold tracking-tight sm:text-4xl">{t('heading')}</h2>
        <p className="mt-4 max-w-2xl text-pretty leading-relaxed text-muted-foreground">{t('description')}</p>
      </Reveal>
      <div className="mt-7">
        {kind === 'QuickDemo' ? <QuickDemo /> : <ChangingDemo kind={kind} />}
      </div>
    </section>
  )
}
