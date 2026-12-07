import { expect, test } from '@playwright/test'

for (const renderer of ['svg', 'canvas']) {
  for (const example of [
    { id: 'grid-bar-line', target: 'A', foreign: '[class="orbcharts-GridPlot[1]-Line"]', count: 4 },
    { id: 'partition-nested-donut', target: 'Desktop', foreign: '.orbcharts-PartitionPlot-Pie', count: 7 },
  ]) {
    test(`${example.id} ${renderer} shares series colors and dims other datasets`, async ({ page }) => {
      await page.goto(`/visual?case=${example.id}&renderer=${renderer}`)
      await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
      const chart = page.locator('[data-visual-chart]')
      const swatches = await chart.locator('.orbcharts-Legend-Legend__legend-item').evaluateAll(items =>
        items.map(item => ({
          label: item.querySelector('text')!.textContent!,
          color: getComputedStyle(item.querySelector('rect')!).fill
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
      await page.mouse.move(box.x + box.width + 5, box.y)
      await expect(foreign).toHaveCSS('opacity', '1')
    })
  }
}
