import { expect, test } from '@playwright/test'

for (const renderer of ['svg', 'canvas']) {
  test('GridPlot retains panel slots and releases title space ' + renderer, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto('/visual?case=grid-multiple-bar&renderer=' + renderer)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    const chart = page.locator('[data-visual-chart]')
    const headings = chart.locator('.orbcharts-GridPlot-PanelLabel text')
    const ticks = chart.locator('.orbcharts-GridPlot-CategoryAxis .tick text')
    const firstGridY = () => chart.locator('.orbcharts-GridPlot-ValueAxis .grid-line').evaluateAll(
      lines => Math.min(...lines.map(line => Math.round(line.getBoundingClientRect().top))))
    const update = (params: Record<string, unknown>) => page.evaluate(p => window.__visualUpdatePlot!(p), params)
    await expect(headings).toHaveText(['A', 'B', 'C'])
    await expect(ticks).toHaveCount(18)
    const initial = await firstGridY()
    await page.evaluate(() => window.__visualShowPanelLabel!(false))
    await expect(headings).toHaveCount(0)
    await expect.poll(firstGridY).toBeLessThan(initial)
    await page.evaluate(() => window.__visualShowPanelLabel!(true))
    await expect.poll(firstGridY).toBe(initial)
    await update({ separateBy: 'none' })
    await expect(headings).toHaveCount(0)
    await expect(ticks).toHaveCount(6)
    await expect.poll(async () => (await ticks.last().boundingBox())!.x).toBeGreaterThan(680)
    await update({ separateBy: 'series', container: { columnGap: 120 } })
    await expect(headings).toHaveText(['A', 'B', 'C'])
    await expect(ticks).toHaveCount(18)

    // The second series must stay on the right even when A is hidden.
    const hideFirst = (hide: boolean) => page.evaluate(hide => window.__visualUpdatePlot!({
      visibleFilter: (d: { series: string }) => !hide || d.series !== 'A'
    }), hide)
    const tooltip = chart.locator('.orbcharts-Tooltip-Tooltip__content')
    await hideFirst(true)
    if (renderer === 'svg') await expect(chart.locator('rect[cursor]')).toHaveCount(12)
    await expect(headings).toHaveText(['A', 'B', 'C'])
    await expect(async () => {
      const tick = (await ticks.nth(7).boundingBox())!
      await page.mouse.move(tick.x + tick.width / 2, tick.y - 45)
      await expect(tooltip).toContainText('B', { timeout: 300 })
      await expect(tooltip).toContainText('68', { timeout: 300 })
      await expect(tooltip).not.toContainText(/[AC]/, { timeout: 300 })
    }).toPass({ timeout: 5000 })
    await hideFirst(false)
    if (renderer === 'svg') await expect(chart.locator('rect[cursor]')).toHaveCount(18)
    await page.mouse.move(0, 0)
    await chart.evaluate(el => Object.assign(el.style, { width: '0px', height: '0px' }))
    await expect(chart).not.toBeVisible()
    await chart.evaluate(el => Object.assign(el.style, { width: '800px', height: '500px' }))
    await expect(headings).toHaveText(['A', 'B', 'C'])
    const title = '很長的系列名稱'.repeat(12)
    await page.evaluate(series => window.__visualSetData!([{ series, category: 'c1', value: 3 }]), title)
    await expect(headings).toHaveCount(1)
    await expect(headings).toHaveAttribute('aria-label', title)
    await expect(headings).toHaveText(/…$/)
    await page.evaluate(() => window.__visualSetData!([]))
    await expect(headings).toHaveCount(0)
    expect(errors).toEqual([])
  })
}

for (const renderer of ['svg', 'canvas']) {
  test('GridPlot restores normalized stacks after merging panels ' + renderer, async ({ page }) => {
    await page.goto('/visual?case=grid-stacked-bar&axisTitles=auto&renderer=' + renderer)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    const axis = page.locator('.orbcharts-GridPlot-StackedValueAxis')
    await page.evaluate(() => window.__visualUpdatePlot!({ stackNormalize: true }))
    await expect(axis).toContainText('%')
    await page.evaluate(() => {
      window.__visualShowPanelLabel!(true)
      window.__visualUpdatePlot!({ separateBy: 'series', container: { columns: 2, rows: 2 } })
    })
    await expect(page.locator('.orbcharts-GridPlot-PanelLabel text')).toHaveText(['A', 'B', 'C'])
    await expect(axis.locator('.axis-title')).toHaveAttribute('transform', /rotate\(-90\)/)
    await expect(axis).not.toContainText('%')
    await expect(axis).toContainText('60')
    await page.evaluate(() => window.__visualUpdatePlot!({ separateBy: 'none' }))
    await expect(axis).toContainText('%')
    await expect(axis.locator('.axis-title')).toHaveAttribute('transform', /rotate\(0\)/)
    await expect(page.locator('.orbcharts-GridPlot-PanelLabel text')).toHaveCount(0)
  })
}

for (const renderer of ['svg', 'canvas']) {
  test('CategoryZoom preserves three categories through a drag and reversal at the edge ' + renderer, async ({ page }) => {
    await page.goto('/visual?case=grid-multiple-line&panelZoom&renderer=' + renderer)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    const ticks = page.locator('.orbcharts-GridPlot-CategoryAxis .tick text')
    const repeated = (first: number) => Array.from({ length: 3 }, () => ['c' + first, 'c' + (first + 1), 'c' + (first + 2)]).flat()
    await expect(ticks).toHaveCount(18)
    const { x, y, width } = await ticks.evaluateAll(nodes => {
      const centers = nodes.map(node => node.getBoundingClientRect()).map(r => r.x + r.width / 2)
      return { x: centers[3], y: nodes[3].getBoundingClientRect().y - 80, width: (centers[5] - centers[0]) * 6 / 5 }
    })
    await page.mouse.move(x, y)
    // At this zoom the unrounded endpoints cross half-integers at different times.
    await page.mouse.wheel(0, -950)
    await expect(ticks).toHaveText(repeated(3))
    await page.mouse.down()
    for (const [distance, first] of [[0.35, 4], [0.8, 4], [0.56, 3], [0.23, 2], [-0.1, 1]]) {
      await page.mouse.move(x - distance * width, y, { steps: 6 })
      await expect(ticks).toHaveText(repeated(first))
    }
    await page.mouse.up()
  })

  test('GridPlot zoom and guide use the local category in both columns ' + renderer, async ({ page }) => {
    const ticks = page.locator('.orbcharts-GridPlot-CategoryAxis .tick text')
    const labels = page.locator('.orbcharts-GridPlot-ValueLabel text')
    const guide = page.locator('.orbcharts-GridPlot-CategoryGuide text')
    const repeated = (categories: string[]) => Array.from({ length: 3 }, () => categories).flat()
    for (const panel of [0, 1]) {
      await page.goto('/visual?case=grid-multiple-line&panelZoom&renderer=' + renderer)
      await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
      await expect(labels).toHaveCount(18)
      await expect(page.locator('.orbcharts-GridPlot-ReferenceLine line')).toHaveCount(3)
      const tick = (await ticks.nth(6 * panel + 1).boundingBox())!
      await page.mouse.move(tick.x + tick.width / 2, tick.y - 80)
      await expect(guide).toHaveText(['c2', 'c2', 'c2'])
      await page.mouse.wheel(0, -530)
      await expect(ticks).toHaveText(repeated(['c1', 'c2', 'c3', 'c4']))
      await expect(labels).toHaveCount(12)
      await page.mouse.down()
      await page.mouse.move(tick.x - 90, tick.y - 80, { steps: 8 })
      await page.mouse.up()
      // During the transition D3 may still be removing ticks from the previous domain.
      await expect(ticks).toHaveText(repeated(['c2', 'c3', 'c4', 'c5']))
      await expect(labels).toHaveCount(12)
    }
  })
}

for (const renderer of ['svg', 'canvas']) {
  test('GridPlot shares each axis title across the full plot and keeps local ticks ' + renderer, async ({ page }) => {
    await page.goto('/visual?case=grid-multiple-bar&axisTitles&renderer=' + renderer)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    const chart = page.locator('[data-visual-chart]')
    const category = chart.locator('.orbcharts-GridPlot-CategoryAxis')
    const title = category.locator('.axis-title')
    const value = chart.locator('.orbcharts-GridPlot-ValueAxis .axis-title')
    const headings = chart.locator('.orbcharts-GridPlot-PanelLabel text')
    const ticks = category.locator('.tick text')
    const patch = (params: Record<string, unknown>) => page.evaluate(p => window.__visualUpdatePlot!(p), params)
    const centerError = () => category.evaluate(axis => {
      const labels = [...axis.querySelectorAll('.tick text')].map(el => el.getBoundingClientRect())
      const centers = labels.map(r => r.x + r.width / 2)
      const title = axis.querySelector('.axis-title')!.getBoundingClientRect()
      return Math.abs(title.x + title.width / 2 - (Math.min(...centers) + Math.max(...centers)) / 2)
    })
    for (const [columns, rows] of [[2, 2], [1, 3], [3, 1]]) {
      await patch({ container: { columns, rows }, styles: { viewportTransitionDuration: 0 } })
      await expect.poll(() => headings.evaluateAll(elements =>
        new Set(elements.map(el => el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2)).size
      )).toBe(columns)
      await expect(title).toHaveCount(1)
      await expect(value).toHaveCount(1)
      await expect(value).toHaveAttribute('transform', /rotate\(-90\)/)
      await expect(ticks).toHaveCount(18)
      await expect.poll(centerError).toBeLessThan(1)
    }
    // Both titles point at the bottom left. The vertical axis must clear
    // the horizontal title even if the layer order changes.
    await patch({ CategoryAxis: { titlePosition: 'start' }, ValueAxis: { titlePosition: 'end' } })
    await expect(title).toHaveAttribute('text-anchor', 'start')
    await expect.poll(async () => {
      const x = (await title.boundingBox())!, y = (await value.boundingBox())!
      return y.y - x.y - x.height
    }).toBeGreaterThanOrEqual(7.99)
    await patch({ direction: 'left-right', container: { columns: 2, rows: 2 },
      CategoryAxis: { titlePosition: 'auto' },
      ValueAxis: { titlePosition: 'auto', title: 'Quarterly channel revenue (USD thousands)' } })
    await expect(title).toHaveAttribute('transform', /rotate\(-90\)/)
    await expect(value).toHaveAttribute('text-anchor', 'middle')
    await expect.poll(async () => {
      const a = (await value.boundingBox())!, b = (await headings.first().boundingBox())!
      return b.y - a.y - a.height
    }).toBeGreaterThanOrEqual(8)
    await page.evaluate(() => window.__visualShowPanelLabel!(false))
    await expect(headings).toHaveCount(0)
    await expect(value).toHaveCount(1)
    await patch({ ValueAxis: { titlePosition: 'end' } })
    await expect(value).toHaveAttribute('text-anchor', 'end')
    await page.evaluate(() => window.__visualSetData!([{ series: 'Only', category: 'Q1', value: 7 }]))
    await expect(ticks).toHaveCount(1)
    await expect(title).toHaveAttribute('text-anchor', 'middle')
    await patch({ separateBy: 'none', ValueAxis: { title: '' } })
    await expect(value).toHaveCount(0)
    await expect(title).toHaveAttribute('text-anchor', 'start')
    await expect(title).toHaveAttribute('transform', /rotate\(0\)/)
  })
}
