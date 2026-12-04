import { defineConfig } from '@playwright/test'

// 視覺回歸測試：只在本機執行（基準圖在 macOS 產生，字型渲染與 Linux 不同）
// 執行：pnpm test:visual；更新基準圖：pnpm test:visual:update
export default defineConfig({
  testDir: './visual-tests',
  snapshotPathTemplate: '{testDir}/__screenshots__/{arg}{ext}',
  timeout: 60_000,
  fullyParallel: true,
  workers: 4,
  reporter: [['list']],
  expect: {
    toHaveScreenshot: {
      // 反鋸齒等極小差異容許範圍
      maxDiffPixelRatio: 0.002,
      animations: 'disabled'
    }
  },
  use: {
    baseURL: 'http://localhost:3000',
    // 使用本機已安裝的 Google Chrome，不另外下載瀏覽器
    channel: 'chrome',
    viewport: { width: 900, height: 600 },
    deviceScaleFactor: 1,
    colorScheme: 'light',
    // 固定瀏覽器語系，讓 locale: 'auto' 的數字格式在每台電腦上相同
    locale: 'en-US'
  },
  webServer: {
    command: 'pnpm dev',
    url: 'http://localhost:3000',
    reuseExistingServer: true,
    timeout: 120_000
  }
})
