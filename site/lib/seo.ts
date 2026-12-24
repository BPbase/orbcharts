import type { Metadata } from 'next'

export const siteUrl = 'https://orbcharts.org'

export function pageMetadata(locale: string, path: string, title: string, description?: string): Metadata {
  const url = (lang: string) => siteUrl + '/' + lang + path
  const fullTitle = path ? title + ' | OrbCharts' : 'OrbCharts — ' + title
  const isZh = locale === 'zh'
  return {
    title: { absolute: fullTitle },
    description,
    alternates: {
      canonical: url(locale),
      languages: { en: url('en'), 'zh-Hant': url('zh'), 'x-default': url('en') },
    },
    openGraph: {
      type: 'website', siteName: 'OrbCharts', url: url(locale),
      title: fullTitle, description,
      images: [{
        url: `${siteUrl}/images/orbcharts-${isZh ? 'zh' : 'en'}.png`,
        width: 1200,
        height: 630,
        alt: isZh ? 'OrbCharts — 資料驅動的 JavaScript 圖表函式庫' : 'OrbCharts — Data-driven JavaScript chart library',
      }],
    },
  }
}
