import { expect, test } from '@playwright/test'

for (const renderer of ['svg', 'canvas']) {
  test(`MatrixPlot 的 Legend 在清空後顯示新資料的色階範圍（${renderer}）`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(`/visual?case=matrix-heatmap&renderer=${renderer}`)

    const labels = page.locator('.orbcharts-Legend-Legend__continuous-card text.value')
    await expect(labels).toHaveCount(2)
    const bar = page.locator('.orbcharts-Legend-Legend__continuous-card rect.bar')
    await page.evaluate(() => window.__visualUpdatePlot!({ Legend: { listRectHeight: 8 } }, 2))
    await expect(bar).toHaveAttribute('height', '8')
    await page.evaluate(() => window.__visualUpdatePlot!({ Legend: { colorBarThickness: 14, symbolHeight: 5 } }, 2))
    await expect(bar).toHaveAttribute('height', '14')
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

for (const renderer of ['svg', 'canvas']) {
  test(`Legend follows visible data layers with a retained value axis (${renderer})`, async ({ page }) => {
    await page.goto(`/visual?case=grid-bar-line&renderer=${renderer}`)
    await page.waitForFunction(() => typeof window.__visualShowLine === 'function')
    await page.evaluate(() => {
      window.__visualSetData!([['A', 'Shared'], ['B', 'Shared']].map(names =>
        names.map(series => ({ series, category: 'Q1', value: 1 }))))
      window.__visualShowLine!(true)
    })
    const labels = page.locator('.orbcharts-Legend-Legend__legend-item text')
    const names = () => labels.evaluateAll(nodes => nodes.map(n => n.textContent).sort())
    await expect.poll(names).toEqual(['A', 'B', 'Shared'])
    const symbols = () => labels.evaluateAll(nodes => Object.fromEntries(nodes.map(n =>
      [n.textContent, n.parentElement?.querySelector('[data-symbol]')?.getAttribute('data-symbol')])))
    await expect.poll(symbols).toEqual({ A: 'rect', B: 'line', Shared: 'rect' })
    await page.evaluate(() => window.__visualShowLine!(false))
    await expect.poll(names).toEqual(['A', 'Shared'])
    await expect(page.locator('[class="orbcharts-GridPlot[1]-ValueAxis"]')).toBeVisible()
    await page.evaluate(() => window.__visualShowLine!(true))
    await expect.poll(names).toEqual(['A', 'B', 'Shared'])
    await expect.poll(symbols).toEqual({ A: 'rect', B: 'line', Shared: 'rect' })
  })
}

for (const renderer of ['svg', 'canvas']) {
  test(`Legend resolves folded series, point styles and legacy dimensions (${renderer})`, async ({ page }) => {
    await page.goto(`/visual?case=grid-fold-dual-axis&renderer=${renderer}`)
    const symbols = page.locator('.orbcharts-Legend-Legend__legend-item [data-symbol]')
    const shapes = () => symbols.evaluateAll(nodes => nodes.map(n => n.getAttribute('data-symbol')))
    await expect.poll(shapes).toEqual(['rect', 'lineHollowCircle'])
    await page.evaluate(() => window.__visualUpdatePlot!({
      Line: { lineDashArray: '4 2' }, Point: { onlyShowHighlighted: true }
    }, 1))
    await expect.poll(shapes).toEqual(['rect', 'line'])
    await expect(symbols.last().locator('line')).toHaveAttribute('stroke-dasharray', '4 2')
    await page.evaluate(() => window.__visualUpdatePlot!({
      Point: { onlyShowHighlighted: false, fillColorType: 'data' }
    }, 1))
    await expect.poll(shapes).toEqual(['rect', 'lineCircle'])
    await page.evaluate(() => window.__visualUpdatePlot!({
      Legend: { listRectWidth: 21, listRectHeight: 6, listRectRadius: 3 }
    }, 2))
    await expect.poll(shapes).toEqual(['rect', 'rect'])
    const rect = symbols.last().locator('rect')
    await expect(rect).toHaveAttribute('width', '21')
    await expect(rect).toHaveAttribute('height', '6')
    await expect(rect).toHaveAttribute('rx', '3')
    await page.evaluate(() => window.__visualUpdatePlot!({
      Legend: { symbol: 'auto', symbolWidth: 'auto', symbolHeight: 'auto', symbolRectRadius: 0 }
    }, 2))
    await expect.poll(shapes).toEqual(['rect', 'lineCircle'])
    await expect(symbols.last().locator('line')).toHaveAttribute('x2', '24')
    await expect(symbols.first().locator('rect')).toHaveAttribute('rx', '0')
  })

  test(`Legend accepts per-item overrides and restores composite areas (${renderer})`, async ({ page }) => {
    await page.goto(`/visual?case=grid-legend-symbols&renderer=${renderer}`)
    const symbols = page.locator('.orbcharts-Legend-Legend__legend-item [data-symbol]')
    const shapes = () => symbols.evaluateAll(nodes => nodes.map(n => n.getAttribute('data-symbol')))
    await expect.poll(shapes).toEqual(['rect', 'circle', 'hollowCircle', 'line', 'lineCircle', 'lineHollowCircle', 'area', 'triangle'])
    await page.evaluate(() => window.__visualUpdatePlot!({
      Legend: { symbol: 'triangle', items: [
        { label: 'A', colorType: 'primary' }, { label: 'B', colorType: 'primary', symbol: 'line' }
      ] }
    }, 1))
    await expect.poll(shapes).toEqual(['triangle', 'line'])
    await page.evaluate(() => window.__visualUpdatePlot!({ Legend: { items: 'auto', symbol: 'auto' } }, 1))
    await expect.poll(shapes).toEqual(['area', 'area', 'area'])
    await expect(symbols.locator('circle')).toHaveCount(3)
    await expect(symbols.locator('line')).toHaveCount(3)
  })
}
