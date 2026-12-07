import type { MetadataRoute } from 'next'
import { routing } from '@/lib/i18n/routing'
import { getDocSlugs } from '@/lib/docs'
import { exampleRegistry } from '@/lib/examples/registry'
import { siteUrl } from '@/lib/seo'

export const dynamic = 'force-static'

export default function sitemap(): MetadataRoute.Sitemap {
  return routing.locales.flatMap(locale => {
    const docs = getDocSlugs(locale).map(slug => ['docs', ...slug].join('/'))
    const examples = exampleRegistry.map(({ id }) => 'playground/' + id)
    return ['', 'demo', 'playground', ...examples, ...docs].map(path => ({
      url: [siteUrl, locale, path].filter(Boolean).join('/'),
    }))
  })
}
