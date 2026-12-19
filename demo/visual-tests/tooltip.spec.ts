import { expect, test } from '@playwright/test'

for (const example of [
  // The hit ellipse stays at the original radius as the visible point grows.
  { id: 'scatter-trend-line', marks: '.orbcharts-ScatterPlot-Point ellipse', text: 'New sample' },
  { id: 'scatter-hexbin', marks: '.orbcharts-ScatterPlot-Hexbin path', text: /Count\s*3/ }
]) {
  test(`${example.id} 的 Tooltip 在清空後可讀取新資料`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(`/visual?case=${example.id}&renderer=svg`)
    const marks = page.locator(example.marks)
    await expect(marks.first()).toBeVisible()
    const tooltip = page.locator('.orbcharts-Tooltip-Tooltip__content')
    await expect(async () => {
      await marks.last().hover()
      await expect(tooltip).toBeVisible({ timeout: 300 })
    }).toPass({ timeout: 5000 })
    await page.evaluate(() => window.__visualSetData!([]))
    await expect(marks).toHaveCount(0)

    await page.evaluate(() => window.__visualSetData!([1, 2, 3].map(i => ({
      id: String(i), series: 'A', name: 'New sample', category: 'Replacement group', value: i, x: 20, y: 30
    }))))
    const mark = marks.last()
    await expect(mark).toBeVisible()
    await expect(async () => {
      await mark.hover()
      await expect(tooltip).toContainText(example.text, { timeout: 300 })
    }).toPass({ timeout: 5000 })
    if (example.id === 'scatter-hexbin') {
      const row = tooltip.locator('text')
      await expect(row).toHaveCount(1)
      await expect(row).toHaveAttribute('y', '0')
    }
    expect(errors).toEqual([])
  })
}

for (const renderer of ['svg', 'canvas']) {
  test(`連續時間軸縮放至資料空檔時清除 Tooltip（${renderer}）`, async ({ page }) => {
    await page.goto(`/visual?case=grid-continuous-time&renderer=${renderer}`)
    await page.waitForFunction(() => (window as any).__visualReady === true)
    const chart = await page.locator('[data-visual-chart]').boundingBox()
    if (!chart) throw new Error('找不到繪圖區')
    const x = chart.x + chart.width * 0.55
    const y = chart.y + chart.height * 0.55
    const tooltip = page.locator('.orbcharts-Tooltip-Tooltip__content')
    const hoverArea = async () => {
      await page.mouse.move(x - 2, y)
      await page.mouse.move(x, y)
    }
    await expect(async () => {
      await hoverArea()
      await expect(tooltip).toBeVisible({ timeout: 300 })
    }).toPass()
    await page.mouse.wheel(0, -1600)
    // 原圖有跨越多個 15 分鐘的刻度，放大到兩個樣本之間後只剩一個。
    const ticks = page.locator('.orbcharts-GridPlot-CategoryAxis .tick')
    await expect(ticks).toHaveCount(1)
    await expect(async () => {
      await hoverArea()
      await expect(tooltip).toBeHidden({ timeout: 300 })
    }).toPass()
  })
}

test.describe('中文語系的六角密度圖', () => {
  test.use({ locale: 'zh-TW' })
  test('計數直接顯示在第一列', async ({ page }) => {
    await page.goto('/visual?case=scatter-hexbin&renderer=svg')
    const mark = page.locator('.orbcharts-ScatterPlot-Hexbin path').last()
    const rows = page.locator('.orbcharts-Tooltip-Tooltip__content text')
    await expect(async () => {
      await mark.hover()
      await expect(rows).toHaveText([/筆數\s*\d+/], { timeout: 300 })
      await expect(rows).toHaveAttribute('y', '0')
    }).toPass({ timeout: 5000 })
  })
})
