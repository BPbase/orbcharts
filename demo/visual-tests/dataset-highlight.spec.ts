import { expect, test } from '@playwright/test'

for (const renderer of ['svg', 'canvas']) {
  for (const example of [
    { id: 'grid-fold-dual-axis', target: 'Revenue', foreign: '[class="orbcharts-GridPlot[1]-Line"]', count: 2 },
    { id: 'grid-bar-line', target: 'A', foreign: '[class="orbcharts-GridPlot[1]-Line"]', count: 4 },
    { id: 'partition-nested-donut', target: 'Desktop', foreign: '.orbcharts-PartitionPlot-Pie', count: 7 },
  ]) {
    test(`${example.id} ${renderer} shares series colors and dims unrelated plots`, async ({ page }) => {
      await page.goto(`/visual?case=${example.id}&renderer=${renderer}`)
      await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
      const chart = page.locator('[data-visual-chart]')
      const swatches = await chart.locator('.orbcharts-Legend-Legend__legend-item').evaluateAll(items =>
        items.map(item => ({
          label: item.querySelector('text')!.textContent!,
          color: getComputedStyle(item.querySelector('[data-symbol]')!).color
        }))
      )
      expect(new Set(swatches.map(s => s.color)).size).toBe(example.count)
      // Sample the painted chart (not the legend), including Canvas renderers.
      const png = (await chart.screenshot()).toString('base64')
      const positions = await page.evaluate(async ({ png, swatches }) => {
        const img = new Image()
        img.src = 'data:image/png;base64,' + png
        await img.decode()
        const canvas = document.createElement('canvas')
        canvas.width = img.width
        canvas.height = img.height
        const ctx = canvas.getContext('2d')!
        ctx.drawImage(img, 0, 0)
        const pixels = ctx.getImageData(0, 0, img.width, img.height).data
        return swatches.map(({ color }) => {
          const [r, g, b] = color.match(/\d+/g)!.map(Number)
          const matches: { x: number; y: number }[] = []
          for (let y = 25; y < img.height - 90; y += 2) {
            for (let x = 20; x < img.width - 20; x += 2) {
              const i = 4 * (y * img.width + x)
              if (pixels[i] === r && pixels[i + 1] === g && pixels[i + 2] === b) matches.push({ x, y })
            }
          }
          return matches[Math.floor(matches.length / 2)] ?? null
        })
      }, { png, swatches })
      expect(positions.every(Boolean)).toBe(true)
      const target = positions[swatches.findIndex(s => s.label === example.target)]!
      const box = (await chart.boundingBox())!
      await page.mouse.move(box.x + target.x, box.y + target.y)
      const foreign = chart.locator(example.foreign)
      await expect(foreign).toHaveCSS('opacity', '0.3')
      const leave = () => page.mouse.move(box.x + box.width + 5, box.y)
      if (example.id === 'grid-fold-dual-axis') {
        const points = chart.locator('[class="orbcharts-GridPlot[1]-Point"]')
        const bars = chart.locator('.orbcharts-GridPlot-Bar')
        const mode = (highlightTarget: string) => page.evaluate(highlightTarget =>
          window.__visualUpdatePlot!({ styles: { highlightTarget } }, 1), highlightTarget)
        await expect(points).toHaveCSS('opacity', '0.3')
        await expect(chart.locator('[class="orbcharts-GridPlot[1]-ValueAxis"]')).toHaveCSS('opacity', '1')
        await mode('category')
        await expect(foreign).toHaveCSS('opacity', '1')
        await mode('series')
        await expect(foreign).toHaveCSS('opacity', '0.3')
        await mode('none')
        await expect(points).toHaveCSS('opacity', '1')
        await mode('datum')
        await expect(foreign).toHaveCSS('opacity', '0.3')
        await leave()
        await expect(foreign).toHaveCSS('opacity', '1')
        const growth = positions[swatches.findIndex(s => s.label === 'Growth')]!
        await page.mouse.move(box.x + growth.x, box.y + growth.y)
        await expect(bars).toHaveCSS('opacity', '0.3')
        await leave()
        await expect(bars).toHaveCSS('opacity', '1')
        // A hovered bar can disappear without the pointer moving.
        await page.mouse.move(box.x + target.x, box.y + target.y)
        await expect(foreign).toHaveCSS('opacity', '0.3')
        await page.evaluate(() => window.__visualUpdatePlot!({ visibleSeries: [] }))
        await expect(foreign).toHaveCSS('opacity', '1')
        await leave()
        await page.evaluate(() => window.__visualUpdatePlot!({ visibleSeries: ['Revenue'] }))
        // A filtered default is not an active hover. Updating the visible
        // series must also work when both plots now share the same IDs.
        await page.evaluate(() => window.__visualUpdatePlot!({
          visibleSeries: ['Revenue'], styles: { highlightDefault: 'missing' }
        }, 1))
        await expect(foreign).toHaveCSS('opacity', '1')
        await page.mouse.move(box.x + target.x, box.y + target.y)
        await expect(foreign).toHaveCSS('opacity', '1')
      }
      await leave()
      await expect(foreign).toHaveCSS('opacity', '1')
    })
  }
}
