import { getTranslations } from 'next-intl/server'
import { Reveal } from './Reveal'
import { QuickDemo } from './QuickDemo'

import { ChangingDemo } from './ChangingDemo'

export async function QuickDemoSection({ kind = 'QuickDemo' }: { kind?: 'QuickDemo' | 'encoding' | 'motion' }) {
  const t = await getTranslations(`Home.${kind}`)

  return (
    <section aria-labelledby={`demo-${kind}`} className="border-t bg-muted/30">
      <div className="mx-auto w-full max-w-site px-4 md:px-6 lg:px-8 py-20 sm:py-28">
        <Reveal>
          <h2
            id={`demo-${kind}`}
            className="text-center text-3xl font-bold tracking-tight sm:text-4xl"
          >
            {t('heading')}
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-center text-muted-foreground">
            {t('description')}
          </p>
        </Reveal>
        <div className="mt-12">
          {kind === 'QuickDemo' ? <QuickDemo /> : <ChangingDemo kind={kind} />}
        </div>
      </div>
    </section>
  )
}
