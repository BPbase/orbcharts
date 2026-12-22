import type { Metadata } from 'next'

export const siteUrl = 'https://orbcharts.org'

export function pageMetadata(locale: string, path: string, title: string, description?: string): Metadata {
  const url = (lang: string) => siteUrl + '/' + lang + path
  const fullTitle = path ? title + ' | OrbCharts' : 'OrbCharts — ' + title
  return {
    title: { absolute: fullTitle },
    description,
    alternates: {
      canonical: url(locale),
      languages: { en: url('en'), 'zh-Hant': url('zh'), 'x-default': url('en') },
    },
    openGraph: {
      type: 'website', siteName: 'OrbCharts', url: url(locale),
      title: fullTitle, description, images: [siteUrl + '/images/logo_light_xl_temp2.png'],
    },
  }
}
