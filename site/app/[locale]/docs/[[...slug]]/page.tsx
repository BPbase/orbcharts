import { pageMetadata } from '@/lib/seo'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { compileMDX } from 'next-mdx-remote/rsc'
import remarkGfm from 'remark-gfm'
import rehypeSlug from 'rehype-slug'
import rehypePrettyCode from 'rehype-pretty-code'
import { setRequestLocale } from 'next-intl/server'
import { routing, type Locale } from '@/lib/i18n/routing'
import { getDoc, getDocSlugs, type DocFrontmatter } from '@/lib/docs'
import { mdxComponents } from '@/components/mdx-components'

interface Props {
  params: Promise<{ locale: string; slug?: string[] }>
}

// GitHub Pages 需要靜態輸出舊網址。導覽與 sitemap 仍只收錄目前的文件。
const legacyDocs = new Map([
  ['data-formats/series', 'data-formats/fields'],
  ['data-formats/grid', 'data-formats/fields'],
  ['data-formats/multivariate', 'data-formats/dimensions'],
  ['data-formats/graph', 'data-formats/relationships'],
  ['data-formats/tree', 'data-formats/relationships'],
])

function canonicalSlug(slug: string[]) {
  return legacyDocs.get(slug.join('/'))?.split('/') ?? slug
}

export function generateStaticParams() {
  const params: { locale: string; slug: string[] }[] = []
  for (const locale of routing.locales) {
    for (const path of legacyDocs.keys()) {
      params.push({ locale, slug: path.split('/') })
    }
    for (const slug of getDocSlugs(locale)) {
      params.push({ locale, slug })
    }
  }
  return params
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug: requested = [] } = await params
  const slug = canonicalSlug(requested)
  const doc = getDoc(locale as Locale, slug)
  if (!doc) return {}
  return pageMetadata(locale, '/' + ['docs', ...slug].join('/'), doc.frontmatter.title, doc.frontmatter.description)
}

export default async function DocPage({ params }: Props) {
  const { locale, slug: requested = [] } = await params
  const slug = canonicalSlug(requested)
  if (!routing.locales.includes(locale as Locale)) notFound()
  setRequestLocale(locale)

  const doc = getDoc(locale as Locale, slug)
  if (!doc) notFound()

  const { content } = await compileMDX<DocFrontmatter>({
    source: doc.content,
    components: mdxComponents,
    options: {
      mdxOptions: {
        remarkPlugins: [remarkGfm],
        rehypePlugins: [
          rehypeSlug,
          [
            rehypePrettyCode,
            { theme: 'github-dark', keepBackground: true },
          ],
        ],
      },
    },
  })

  return (
    <article className="prose prose-zinc dark:prose-invert max-w-3xl prose-headings:scroll-mt-20 prose-table:text-sm">
      {content}
    </article>
  )
}
