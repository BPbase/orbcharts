import { expect, test } from '@playwright/test'

for (const example of [
  { id: 'scatter-trend-line', marks: '.orbcharts-ScatterPlot-Point circle', text: 'New sample' },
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
    // Tooltip 會在懸停後訂閱游標位置；連續移動模擬實際進入圖形。
    await expect(async () => {
      await mark.hover()
      await expect(tooltip).toContainText(example.text, { timeout: 300 })
    }).toPass({ timeout: 5000 })
    expect(errors).toEqual([])
  })
}
