import { getTranslations } from 'next-intl/server'
import { Reveal } from './Reveal'
import { QuickDemo } from './QuickDemo'

import { ChangingDemo } from './ChangingDemo'

export async function QuickDemoSection({ kind = 'QuickDemo' }: { kind?: 'QuickDemo' | 'encoding' | 'motion' }) {
  const t = await getTranslations(`Home.${kind}`)

  const first = kind === 'QuickDemo'

  return (
    <section aria-labelledby={`demo-${kind}`} className={first ? 'bg-white text-black' : 'border-t bg-muted/30'}>
      <div className={first ? "pt-8 pb-20 sm:pt-20 sm:pb-28" : "py-20 sm:py-28"}>
        <Reveal className={first ? "ps-[max(5vw,calc((100%_-_1680px)/2))] pe-[5vw]" : "px-4"}>
          <h2
            id={`demo-${kind}`}
            className={first ? "text-balance text-3xl font-bold tracking-tight sm:text-4xl" : "text-center text-3xl font-bold tracking-tight sm:text-4xl"}
          >
            {t('heading')}
          </h2>
          <p className={first ? "mt-4 max-w-2xl text-pretty leading-relaxed text-neutral-600" : "mx-auto mt-4 max-w-2xl text-center text-muted-foreground"}>
            {t('description')}
          </p>
        </Reveal>
        <div className={`mx-auto w-full max-w-site px-4 md:px-6 lg:px-8 text-foreground ${first ? 'mt-7 sm:mt-12' : 'mt-12'}`}>
          {kind === 'QuickDemo' ? <QuickDemo /> : <ChangingDemo kind={kind} />}
        </div>
      </div>
    </section>
  )
}
