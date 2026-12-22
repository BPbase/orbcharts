import path from 'node:path'
import type { NextConfig } from 'next'
import createNextIntlPlugin from 'next-intl/plugin'
import createMDX from '@next/mdx'

const withNextIntl = createNextIntlPlugin('./lib/i18n/request.ts')

const withMDX = createMDX({
  extension: /\.mdx?$/,
  options: {
    remarkPlugins: [],
    rehypePlugins: [],
  },
})

// 部署於自訂網域 https://orbcharts.org 的根目錄，不需要路徑前綴
const BASE_PATH = ''

const nextConfig: NextConfig = {
  output: 'export',
  basePath: BASE_PATH,
  env: {
    NEXT_PUBLIC_BASE_PATH: BASE_PATH,
  },
  images: {
    // static export 沒有 Image Optimization API 可用
    unoptimized: true,
  },
  pageExtensions: ['js', 'jsx', 'md', 'mdx', 'ts', 'tsx'],
  turbopack: {
    // pnpm workspace：packages/@orbcharts/* 透過 symlink 連進來，root 要指到 monorepo 根目錄
    root: path.join(__dirname, '..'),
  },
}

export default withNextIntl(withMDX(nextConfig))
