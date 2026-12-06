import { expect, test } from '@playwright/test'

const cases = {
  'grid-bar': ['CategoryAxis', 'ValueAxis'],
  'grid-stacked-bar': ['StackedValueAxis'],
  'range-bar': ['CategoryAxis', 'ValueAxis'],
  'ranked-bubble': ['CategoryAxis', 'RankAxis'],
  'scatter-bubble': ['XYAxes.xAxis', 'XYAxes.yAxis'],
  'scatter-hexbin': ['XYAxes.xAxis', 'XYAxes.yAxis'],
  'matrix-heatmap': ['SeriesAxis', 'CategoryAxis'],
  'distribution-histogram': ['ValueAxis'],
  'timeline-gantt': ['TimeAxis'],
  'polar-radar': ['PolarAxis'],
  'racing-bar': ['ValueAxis', 'SeriesLabel'],
  'racing-line': ['RacingAxes.xAxis', 'RacingAxes.yAxis']
}

for (const [id, axes] of Object.entries(cases)) {
  test(`${id} updates and clears its axis titles`, async ({ page }) => {
    await page.goto(`/visual?case=${id}&renderer=svg`)
    await page.waitForFunction(() => !!window.__visualUpdatePlot)
    for (const path of axes) {
      const [layer, axis] = path.split('.')
      const setTitle = (title: string) => page.evaluate(({ layer, axis, title }) => {
        const params = { title, titleOffset: [2, 1], titleColorType: 'data' }
        window.__visualUpdatePlot!({ [layer]: axis ? { [axis]: params } : params })
      }, { layer, axis, title })
      const text = page.locator('svg').getByText(path, { exact: true }).first()
      await setTitle(path)
      await expect(text).toBeVisible()
      await expect(text).toHaveCSS('fill', id === 'matrix-heatmap' ? 'rgb(126, 166, 224)' : 'rgb(78, 121, 167)')
      await setTitle('')
      await expect(text).toHaveCount(0)
    }
  })
}

test('MatrixPlot offsets only the requested title in chart pixels', async ({ page }) => {
  await page.goto('/visual?case=matrix-heatmap&renderer=canvas')
  await page.waitForFunction(() => !!window.__visualUpdatePlot)
  const titles = page.locator('.orbcharts-MatrixPlot-SeriesAxis text.axis-title')
  await expect(titles).toHaveCount(0)
  await page.evaluate(() => window.__visualUpdatePlot!({
    styles: { padding: { top: 100, left: 100, bottom: 100, right: 100 } },
    SeriesAxis: { title: 'Sales channel' }
  }))
  await expect(titles).toBeVisible()
  const before = (await titles.boundingBox())!
  await page.evaluate(() => window.__visualUpdatePlot!({ SeriesAxis: { titleOffset: [9, 5] } }))
  await expect.poll(async () => {
    const after = (await titles.boundingBox())!
    return [Math.round(after.x - before.x), Math.round(after.y - before.y)]
  }).toEqual([9, 5])
  await expect(page.locator('.orbcharts-MatrixPlot-CategoryAxis text.axis-title')).toHaveCount(0)
})
