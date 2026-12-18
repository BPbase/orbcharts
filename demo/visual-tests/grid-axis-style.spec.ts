import { expect, test, type Page } from '@playwright/test'

const category = '.orbcharts-GridPlot-CategoryAxis'
const value = '.orbcharts-GridPlot-ValueAxis'

async function show(page: Page, id: string, renderer: string) {
  await page.goto('/visual?case=' + id + '&renderer=' + renderer)
  await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
}

function update(page: Page, patch: Record<string, unknown>, index = 0) {
  return page.evaluate(({ params, index }) => window.__visualUpdatePlot!(params, index), { params: patch, index })
}

for (const renderer of ['svg', 'canvas']) {
  test('coincident zero, boundary and grid lines survive layer reordering ' + renderer, async ({ page }) => {
    await show(page, 'grid-bar', renderer)
    const zero = page.locator(value + ' .zero-line[d]')
    const boundary = page.locator(category + ' .axis-line[d]')
    const grids = page.locator(value + ' .grid-line[d]')
    await expect(zero).toHaveCount(1)
    await expect(page.locator(category + ' .axis-segment')).toHaveCount(0)
    const count = await grids.count()
    expect(count).toBeGreaterThan(1)
    await update(page, { CategoryAxis: { axisLineVisible: true }, styles: { viewportTransitionDuration: 0 } })
    await expect(page.locator(category + ' .axis-line')).toHaveCount(1)
    await expect(boundary).toHaveCount(0)
    await page.evaluate(() => window.__visualShowValueAxis!(false))
    await expect(boundary).toHaveCount(1)
    await page.evaluate(() => window.__visualShowValueAxis!(true))
    await expect(zero).toHaveCount(1)
    await expect(boundary).toHaveCount(0)
    await page.evaluate(() => window.__visualShowCategoryAxis!(false))
    await expect(page.locator(category)).toHaveCount(0)
    await page.evaluate(() => window.__visualShowCategoryAxis!(true))
    await expect(page.locator(category + ' .axis-line')).toHaveCount(1)
    await expect(boundary).toHaveCount(0)
    await update(page, { ValueAxis: { zeroLineVisible: false } })
    await expect(boundary).toHaveCount(1)
    await expect(zero).toHaveCount(0)
    await expect(grids).toHaveCount(count)
    await update(page, { CategoryAxis: { axisLineVisible: false } })
    await expect(grids).toHaveCount(count + 1)
    await update(page, { ValueAxis: { gridLineVisible: false } })
    await expect(grids).toHaveCount(0)
    await update(page, { ValueAxis: { zeroLineVisible: true } })
    await expect(zero).toHaveCount(1)
    await update(page, { valueScale: { scaleDomain: [10, 100] } })
    await expect(zero).toHaveCount(0)
  })

  test('short marks, grid styling and text visibility are independent ' + renderer, async ({ page }) => {
    await show(page, 'grid-bar', renderer)
    const label = page.locator(category + ' .tick text').first()
    const before = await label.boundingBox()
    await update(page, { CategoryAxis: { tickVisible: true, tickSize: 9, tickDashArray: '2 2',
      gridLineVisible: true, gridLineDashArray: '5 3' } })
    const mark = page.locator(category + ' .tick-mark').first()
    const grid = page.locator(category + ' .grid-line[d]').first()
    await expect(mark).toHaveAttribute('stroke-dasharray', '2 2')
    await expect(grid).toHaveAttribute('stroke-dasharray', '5 3')
    // Measure the centerline. Browser bounding boxes can include the 1px stroke.
    expect(await mark.evaluate(el => {
      const path = el as SVGPathElement
      const matrix = path.getScreenCTM()!
      const from = path.getPointAtLength(0).matrixTransform(matrix)
      const to = path.getPointAtLength(path.getTotalLength()).matrixTransform(matrix)
      return Math.hypot(to.x - from.x, to.y - from.y)
    })).toBeCloseTo(9)
    expect(await label.boundingBox()).toEqual(before)
    await update(page, { CategoryAxis: { tickTextVisible: false } })
    await expect(label).toBeHidden()
    await expect(mark).toHaveCount(1)
    await expect(grid).toHaveCount(1)
    await update(page, { ValueAxis: { tickFullLine: false } })
    await expect(page.locator(value + ' .tick-mark').first()).toHaveCount(1)
    await expect(page.locator(value + ' .axis-segment[d]')).toHaveCount(0)
    await update(page, { ValueAxis: { zeroLineVisible: true } })
    await expect(page.locator(value + ' .zero-line[d]')).toHaveCount(1)
  })

  test('dual numeric axes switch roles and respect per-field overrides ' + renderer, async ({ page }) => {
    await show(page, 'grid-fold-dual-axis', renderer)
    const right = page.locator('[class="orbcharts-GridPlot[1]-ValueAxis"]')
    const marks = right.locator('.tick-mark')
    const grids = right.locator('.grid-line[d]')
    const count = await right.locator('.tick text').count()
    expect(count).toBeGreaterThan(1)
    await expect(page.locator(value + ' .grid-line[d]').first()).toBeAttached()
    await expect(page.locator(value + ' .tick-mark')).toHaveCount(0)
    await expect(page.locator('.zero-line[d]')).toHaveCount(2)
    await expect(marks).toHaveCount(count)
    await expect(grids).toHaveCount(0)
    await update(page, { ValueAxis: { gridLineVisible: true, tickVisible: false } }, 1)
    await expect(grids.first()).toBeAttached()
    await expect(marks).toHaveCount(0)
    await update(page, { ValueAxis: { tickVisible: 'auto' } }, 1)
    await expect(marks).toHaveCount(count)
    await expect(grids.first()).toBeAttached()
    await update(page, { ValueAxis: { gridLineVisible: 'auto' } }, 1)
    await expect(grids).toHaveCount(0)
    await page.evaluate(() => window.__visualShowValueAxis!(false))
    await expect(grids.first()).toBeAttached()
    await expect(marks).toHaveCount(0)
    await page.evaluate(() => window.__visualShowValueAxis!(true))
    await expect(grids).toHaveCount(0)
    await expect(marks).toHaveCount(count)
    await expect(page.locator('.zero-line[d]')).toHaveCount(2)
  })

  test('continuous time follows the scale until the grid is explicitly disabled ' + renderer, async ({ page }) => {
    await show(page, 'grid-continuous-time', renderer)
    const grids = page.locator(category + ' .grid-line[d]')
    await expect(grids.first()).toHaveCount(1)
    await expect(page.locator(category + ' .zero-line')).toHaveCount(0)
    await update(page, { categoryScale: { scaleType: 'band' }, styles: { viewportTransitionDuration: 0 } })
    await expect(grids).toHaveCount(0)
    await update(page, { CategoryAxis: { gridLineVisible: false }, categoryScale: { scaleType: 'time' } })
    await expect(page.locator(category + ' .tick text')).toHaveCount(5)
    await expect(grids).toHaveCount(0)
    await update(page, { CategoryAxis: { gridLineVisible: 'auto' } })
    await expect(grids).toHaveCount(5)
  })
}

test('overlaid plots share a zero line, separate panels each keep their own', async ({ page }) => {
  await show(page, 'grid-bar-line', 'svg')
  await expect(page.locator('.zero-line[d]')).toHaveCount(1)
  await expect(page.locator('[class="orbcharts-GridPlot[1]-ValueAxis"] .tick-mark').first()).toBeAttached()
  await show(page, 'grid-multiple-bar&overlayGrid=1', 'svg')
  await expect(page.locator('.tick-mark')).toHaveCount(0)
  await expect(page.locator('.zero-line[d]')).toHaveCount(4)
  await show(page, 'grid-multiple-bar', 'canvas')
  await expect(page.locator('.zero-line[d]')).toHaveCount(3)
})

test('reversed axes deduplicate at either edge and use the effective band scale on fallback', async ({ page }) => {
  await show(page, 'grid-bar', 'svg')
  await update(page, {
    direction: 'right-left', categoryScale: { scaleType: 'time' },
    styles: { viewportTransitionDuration: 0 },
    CategoryAxis: { axisLineVisible: true, tickTextRotate: 30 },
    ValueAxis: { opposite: true }, valueScale: { scaleDomain: [0, 100] }
  })
  const zero = page.locator(value + ' .zero-line[d]')
  const boundary = page.locator(category + ' .axis-line[d]')
  await expect(page.locator(category + ' .axis-line')).toHaveCount(1)
  await expect(page.locator(category + ' .grid-line[d]')).toHaveCount(0)
  await expect.poll(async () => (await zero.boundingBox())?.width).toBeLessThan(2)
  await expect(boundary).toHaveCount(0)
  await update(page, { direction: 'top-down' })
  await expect.poll(async () => (await zero.boundingBox())?.height).toBeLessThan(2)
  await expect(boundary).toHaveCount(0)
  await update(page, { valueScale: { scaleDomain: [-100, 0] } })
  await expect(boundary).toHaveCount(1)
  await expect(zero).toHaveCount(1)
  expect((await zero.boundingBox())!.y).toBeGreaterThan((await boundary.boundingBox())!.y)
})

// At this height a scaled tick can measure 37.000122 px instead of 37 px.
// Alternating 37/38 px reports used to move both rows by a pixel indefinitely.
test.describe('GridPlot panel padding at Retina scale', () => {
  test.use({ viewport: { width: 2560, height: 1345 }, deviceScaleFactor: 2 })
  for (const renderer of ['canvas', 'svg']) {
    test('multiple bars settle at a fixed height ' + renderer, async ({ page }) => {
      await show(page, 'grid-multiple-bar&theme=pulsar', renderer)
      const chart = page.locator('[data-visual-chart]')
      await chart.evaluate(node => Object.assign(node.style, { width: '1117px', height: '1224px' }))
      const labels = chart.locator(category + ' .tick text')
      await expect(labels.first()).toBeVisible()
      await expect.poll(() => labels.first().evaluate(n => n.getBoundingClientRect().top)).toBeGreaterThan(500)
      const positions = () => labels.evaluateAll(async nodes => {
        const frames = new Set<string>()
        for (let i = 0; i < 60; i++) {
          await new Promise(requestAnimationFrame)
          if (i >= 20) frames.add(nodes.map(n => Math.round(n.getBoundingClientRect().top)).join(','))
        }
        return [...frames]
      })
      const initial = await positions()
      expect(initial).toHaveLength(1)
      await page.evaluate(() => window.__visualShowPanelLabel!(false))
      await expect(chart.locator('.orbcharts-GridPlot-PanelLabel text')).toHaveCount(0)
      expect(await positions()).toHaveLength(1)
      await page.evaluate(() => window.__visualShowPanelLabel!(true))
      await expect(chart.locator('.orbcharts-GridPlot-PanelLabel text')).toHaveCount(3)
      expect(await positions()).toEqual(initial)
    })
  }
})
