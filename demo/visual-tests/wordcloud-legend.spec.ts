import { expect, test } from '@playwright/test'

for (const renderer of ['svg', 'canvas']) {
  test(`wordcloud-legend-${renderer} 首次排字只使用圖例外的空間`, async ({ page }) => {
    await page.addInitScript(() => {
      // d3-cloud 每次啟動排版都先在 1 × 1 的離屏 canvas 量測像素比例。
      const read = CanvasRenderingContext2D.prototype.getImageData
      CanvasRenderingContext2D.prototype.getImageData = function (...args) {
        if (!this.canvas.isConnected && this.canvas.width === 1 && this.canvas.height === 1) {
          const root = document.documentElement
          root.dataset.cloudLayouts = String(Number(root.dataset.cloudLayouts ?? 0) + 1)
        }
        return read.apply(this, args)
      }
    })
    await page.goto(`/visual?case=wordcloud-words&renderer=${renderer}&legend=left`)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    await expect(page.locator('html')).toHaveAttribute('data-cloud-layouts', '1')
    const result = await page.locator('[data-visual-chart]').evaluate((chart, renderer) => {
      const right = chart.querySelector('[class$="__legend-card"]')!.getBoundingClientRect().right
      if (renderer === 'svg') {
        const words = [...chart.querySelectorAll('.orbcharts-WordCloudPlot-Words rect')]
        return words.length > 0 && words.every(w => w.getBoundingClientRect().left >= right)
      }
      const canvas = chart.querySelector('canvas')!
      const rect = canvas.getBoundingClientRect()
      const edge = Math.floor((right - rect.left) * canvas.width / rect.width)
      const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
      let painted = false
      for (let i = 3; i < pixels.length; i += 4) {
        if (pixels[i] === 0) continue
        painted = true
        if (Math.floor(i / 4) % canvas.width < edge) return false
      }
      return painted
    }, renderer)
    expect(result).toBe(true)
  })
}
