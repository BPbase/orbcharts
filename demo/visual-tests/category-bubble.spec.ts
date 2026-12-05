import { expect, test } from '@playwright/test'

for (const renderer of ['svg', 'canvas']) {
  test(`分類泡泡區別缺值與零，支援圖例、提示與縮放 (${renderer})`, async ({ page }) => {
    // 記錄 Canvas 實際畫出的橢圓，每次清除畫布就開始新的一幀。
    await page.addInitScript(() => {
      const proto = CanvasRenderingContext2D.prototype
      const clear = proto.clearRect
      const ellipse = proto.ellipse
      proto.clearRect = function (...args) {
        if (this.canvas.closest('.orbcharts-GridPlot-CategoryBubble')) {
          this.canvas.dataset.bubbles = '[]'
          this.canvas.dataset.colors = '[]'
        }
        return clear.apply(this, args)
      }
      proto.ellipse = function (...args) {
        if (this.canvas.dataset.bubbles) {
          const circles = JSON.parse(this.canvas.dataset.bubbles)
          circles.push(args.slice(0, 3))
          const colors = JSON.parse(this.canvas.dataset.colors!)
          colors.push(this.fillStyle)
          this.canvas.dataset.colors = JSON.stringify(colors)
          this.canvas.dataset.bubbles = JSON.stringify(circles)
        }
        return ellipse.apply(this, args)
      }
    })
    await page.goto(`/visual?case=categorical-bubble&renderer=${renderer}`)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    await page.evaluate(() => window.__visualSetData!([
      { series: 'Alpha', category: 'c1', value: 10 },
      { series: 'Alpha', category: 'c2', value: 0 },
      { series: 'Alpha', category: 'c3', value: null },
      { series: 'Alpha', category: 'c4', value: 18 },
      { series: 'Beta', category: 'c3', value: 24 },
      { series: 'Beta', category: 'c4', value: 39 }
    ]))
    const layer = page.locator('.orbcharts-GridPlot-CategoryBubble')
    const circles = () => layer.evaluate(el => {
      const canvas = el.querySelector('canvas')
      if (canvas) return JSON.parse(canvas.dataset.bubbles ?? '[]') as number[][]
      return Array.from(el.querySelectorAll('rect.mark'), rect => {
        const radius = Number(rect.getAttribute('width')) / 2
        return [Number(rect.getAttribute('x')) + radius, Number(rect.getAttribute('y')) + radius, radius]
      })
    })
    const legend = page.locator('.orbcharts-Legend-Legend')
    await expect(legend).toContainText('Alpha')
    await expect(legend).toContainText('Beta')
    await expect.poll(async () => (await circles()).length).toBe(5)
    const colors = await layer.evaluate(el => {
      const canvas = el.querySelector('canvas')
      return canvas ? JSON.parse(canvas.dataset.colors!) as string[]
        : Array.from(el.querySelectorAll('rect.mark'), rect => rect.getAttribute('fill')!)
    })
    const swatches = await legend.locator('g').evaluateAll(groups => groups
      .filter(g => ['Alpha', 'Beta'].includes(g.querySelector(':scope > text')?.textContent?.trim() ?? ''))
      .map(g => g.querySelector('rect')?.getAttribute('fill')))
    expect(new Set(colors.map(c => c.toLowerCase()))).toEqual(new Set(swatches.map(c => c?.toLowerCase())))
    const before = (await circles()).sort((a, b) => a[0] - b[0])
    expect(before.filter(circle => circle[2] === 2)).toHaveLength(1)
    const chart = (await page.locator('[data-visual-chart]').boundingBox())!
    const x = chart.x + before[0][0], y = chart.y + before[0][1]
    const tooltip = page.locator('.orbcharts-Tooltip-Tooltip__content')
    await expect(async () => {
      await page.mouse.move(x - 1, y)
      await page.mouse.move(x, y)
      await expect(tooltip).toContainText('10', { timeout: 400 })
    }).toPass({ timeout: 8000 })
    await page.mouse.wheel(0, -700)
    await expect.poll(async () => (await circles()).length).toBeLessThan(5)
    await expect.poll(async () => Math.max(...(await circles()).map(c => c[2]))).toBeGreaterThan(before[0][2])
  })
}
