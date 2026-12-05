import { expect, test } from '@playwright/test'

for (const renderer of ['svg', 'canvas']) {
  test(`MatrixPlot 的 Legend 在清空後顯示新資料的色階範圍（${renderer}）`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(`/visual?case=matrix-heatmap&renderer=${renderer}`)

    const labels = page.locator('.orbcharts-Legend-Legend__continuous-card text.value')
    await expect(labels).toHaveCount(2)
    await page.evaluate(() => window.__visualSetData!([]))
    await expect(labels).toHaveCount(0)

    await page.evaluate(() => window.__visualSetData!([
      { series: 'New series', category: 'Low', value: 12 },
      { series: 'New series', category: 'High', value: 48 }
    ]))
    await expect(labels).toHaveText(['12', '48'])
    if (renderer === 'svg') {
      const cell = page.locator('.orbcharts-MatrixPlot-HeatCell rect').last()
      const tooltip = page.locator('.orbcharts-Tooltip-Tooltip__content')
      await expect(async () => {
        await cell.hover()
        await expect(tooltip).toContainText('High', { timeout: 300 })
      }).toPass({ timeout: 5000 })
    }
    expect(errors).toEqual([])
  })
}

test('Hexbin 的色階依可見箱的筆數更新', async ({ page }) => {
  await page.goto('/visual?case=scatter-hexbin&renderer=svg')
  const labels = page.locator('.orbcharts-Legend-Legend__continuous-card text.value')
  await expect(labels).toHaveCount(2)
  await page.evaluate(() => window.__visualSetData!([]))
  await expect(labels).toHaveCount(0)
  await page.evaluate(() => window.__visualSetData!([1, 2, 3].map(id => ({
    id: String(id), series: 'A', x: 20, y: 30, value: 1
  }))))
  await expect(labels).toHaveText(['0', '3'])
})
