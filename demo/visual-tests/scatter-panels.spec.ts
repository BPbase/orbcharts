import { expect, test, type Locator } from '@playwright/test'

function projection(chart: Locator) {
  return (i: number, x: number, y: number) => chart.evaluate((el, { i, x, y }) => {
    const pixel = (axis: string, value: number, dim: 'e' | 'f') => {
      const g = el.querySelectorAll('.orbcharts-ScatterPlot-XYAxes-' + axis + '__' + axis + 'Axis')[i]
      const ticks = Array.from(g.querySelectorAll<SVGGElement>('.tick'))
      const [a, b] = ticks
      const ratio = (value - Number(a.textContent)) / (Number(b.textContent) - Number(a.textContent))
      return a.getScreenCTM()![dim] + ratio * (b.getScreenCTM()![dim] - a.getScreenCTM()![dim])
    }
    return { x: pixel('x', x, 'e'), y: pixel('y', y, 'f') }
  }, { i, x, y })
}

for (const renderer of ['svg', 'canvas']) {
  test('ScatterPlot highlights the trajectory but only enlarges the hit point ' + renderer, async ({ page }) => {
    await page.goto('/visual?case=scatter-connected-line&renderer=' + renderer)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    const chart = page.locator('[data-visual-chart]')
    const project = projection(chart)
    const points = await Promise.all([project(0, 41, 58), project(0, 49, 62), project(0, 18, 39)])
    const state = () => chart.evaluate((el, [a, b, c]) => {
      const dots = el.querySelector('.orbcharts-ScatterPlot-Point')!
      const lines = el.querySelector('.orbcharts-ScatterPlot-ConnectedLine')!
      const canvas = dots.querySelector('canvas')
      if (canvas) {
        const pixel = (layer: HTMLCanvasElement, x: number, y: number) => {
          const rect = layer.getBoundingClientRect()
          return layer.getContext('2d')!.getImageData(x - rect.left, y - rect.top, 1, 1).data[3]
        }
        const marks = [a, b, c].map(({ x, y }) =>
          pixel(canvas, x, y) < 150 ? '-' : pixel(canvas, x + 6, y) > 100 ? '+' : 'o')
        const midX = (a.x + b.x) / 2, midY = (a.y + b.y) / 2
        const alpha = Array.from({ length: 9 }, (_, i) =>
          pixel(lines.querySelector('canvas')!, midX, midY + i - 4)).reduce((sum, v) => sum + v)
        return [marks.join(''), Math.round(alpha / 255 / Math.hypot(1, (a.y - b.y) / (a.x - b.x)))]
      }
      const circles = Array.from(dots.querySelectorAll('circle'))
      const marks = [a, b, c].map(({ x, y }) => {
        const dot = circles.find(p => Math.hypot(p.getScreenCTM()!.e - x, p.getScreenCTM()!.f - y) < 1)!
        return Number(getComputedStyle(dot).opacity) < 0.6 ? '-' : dot.r.baseVal.value > 5 ? '+' : 'o'
      })
      return [marks.join(''), parseFloat(getComputedStyle(lines.querySelector('path')!).strokeWidth)]
    }, points)
    await expect.poll(state).toEqual(['ooo', 2])
    await page.mouse.move(points[0].x, points[0].y)
    await expect.poll(state).toEqual(['+--', 3])
    await page.evaluate(() => window.__visualUpdatePlot!({ styles: { highlightTarget: 'series' } }))
    await expect.poll(state).toEqual(['+o-', 3])
    await page.mouse.move(points[1].x, points[1].y)
    await expect.poll(state).toEqual(['o+-', 3])
    // Just outside the original 5 px radius, still inside the enlarged circle.
    await page.mouse.move(points[1].x, points[1].y + 6)
    await expect.poll(state).toEqual(['ooo', 2])
  })

  test('ScatterPlot keeps shared titles, guides and hit targets aligned in series panels ' + renderer, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto('/visual?case=scatter-panels&renderer=' + renderer)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    const chart = page.locator('[data-visual-chart]')
    const labels = chart.locator('.orbcharts-ScatterPlot-PanelLabel text')
    const titles = chart.locator('.orbcharts-ScatterPlot-XYAxes .axis-title')
    const axes = chart.locator('.orbcharts-ScatterPlot-XYAxes-x__xAxis')
    const guide = chart.locator('.orbcharts-ScatterPlot-XYGuide__auxline')
    const tooltip = chart.locator('.orbcharts-Tooltip-Tooltip__content')
    const update = (params: Record<string, unknown>) => page.evaluate(p => window.__visualUpdatePlot!(p), params)
    await expect(labels).toHaveText(['Coast', 'Highlands', 'Plains'])
    await expect(titles).toHaveText(['Income', 'Health'])
    await expect(axes).toHaveCount(3)
    const project = projection(chart)
    const first = await project(0, 0, 80)
    await page.evaluate(() => window.__visualShowPanelLabel!(false))
    await expect(labels).toHaveCount(0)
    await expect(titles).toHaveCount(2)
    await expect.poll(async () => (await project(0, 0, 80)).y).toBeLessThan(first.y)
    await page.evaluate(() => window.__visualShowPanelLabel!(true))
    await expect.poll(async () => (await project(0, 0, 80)).y).toBe(first.y)

    await update({ separateBy: 'none' })
    await expect(labels).toHaveCount(0)
    await expect(axes).toHaveCount(1)
    await expect.poll(async () => (await project(0, 80, 0)).x).toBeGreaterThan(700)
    await update({ separateBy: 'series', container: { columnGap: 100 } })
    await expect(axes).toHaveCount(3)
    await expect(labels).toHaveText(['Coast', 'Highlands', 'Plains'])
    await expect(async () => {
      const point = await project(1, 18, 39)
      await page.mouse.move(point.x, point.y)
      await expect(tooltip).toContainText('Highlands', { timeout: 400 })
    }).toPass({ timeout: 5000 })
    const right = await project(1, 40, 40)
    const bottom = await project(2, 40, 40)
    await page.mouse.move(Math.round(bottom.x), Math.round(bottom.y))
    await expect(guide).toHaveCount(6)
    await expect.poll(async () => Math.abs(await guide.nth(4).evaluate(el => {
      const line = el as SVGLineElement
      return new DOMPoint(line.x1.baseVal.value, 0).matrixTransform(line.getScreenCTM()!).x
    }) - Math.round(bottom.x))).toBeLessThan(1)
    await page.mouse.move(right.x, bottom.y)
    await expect(guide).toHaveCount(0)
    await page.mouse.wheel(0, -300)
    await page.waitForTimeout(250)
    expect((await project(1, 40, 40)).x).toBeCloseTo(right.x, 0)
    await page.mouse.move(right.x, right.y)
    await page.mouse.wheel(0, -300)
    await expect.poll(async () => (await project(1, 18, 39)).x).toBeLessThan(right.x - 100)
    await expect.poll(async () => Math.abs((await project(1, 40, 40)).x - right.x)).toBeLessThan(2)
    await page.evaluate(() => window.__visualSetData!([]))
    await expect(labels).toHaveCount(0)
    expect(errors).toEqual([])
  })
}

test('ScatterPlot keeps a single player and stable panel slots when switching frames', async ({ page }) => {
  await page.goto('/visual?case=scatter-frame-player&renderer=svg')
  await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
  await page.evaluate(() => {
    window.__visualShowPanelLabel!(true)
    window.__visualUpdatePlot!({ separateBy: 'series', container: { columns: 2, rows: 2 } })
  })
  const chart = page.locator('[data-visual-chart]')
  const year = chart.locator('.orbcharts-ScatterPlot-FramePlayer text')
  const bubbles = chart.locator('.orbcharts-ScatterPlot-Bubble circle')
  const labels = chart.locator('.orbcharts-ScatterPlot-PanelLabel text')
  await expect(labels).toHaveCount(3)
  await expect(year).toHaveText(['2019'])
  await expect(bubbles).toHaveCount(3)
  // Switching on PanelLabel starts a new measurement pass. Compare the
  // settled layout before and after playback, not a trial during the switch.
  await expect(chart.locator('.orbcharts-ScatterPlot-XYAxes-x__xAxis')).toHaveCount(3)
  const before = await labels.last().evaluate(async label => {
    let box = label.getBoundingClientRect()
    for (let stable = 0; stable < 5;) {
      await new Promise(requestAnimationFrame)
      const next = label.getBoundingClientRect()
      stable = box.x === next.x && box.y === next.y ? stable + 1 : 0
      box = next
    }
    return { x: box.x, y: box.y, width: box.width, height: box.height }
  })
  await chart.getByRole('button', { name: 'Play', exact: true }).press('Enter')
  await expect(year).not.toHaveText('2019')
  await chart.getByRole('button', { name: 'Pause', exact: true }).press('Space')
  await expect(bubbles).toHaveCount(3)
  expect(await labels.last().boundingBox()).toEqual(before)
})

for (const renderer of ['svg', 'canvas']) {
  test('ScatterPlot keeps same-name observations in their category across mode changes ' + renderer, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto('/visual?case=scatter-category-panels&renderer=' + renderer)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    const chart = page.locator('[data-visual-chart]')
    const labels = chart.locator('.orbcharts-ScatterPlot-PanelLabel text')
    const tooltip = chart.locator('.orbcharts-Tooltip-Tooltip__content')
    const project = projection(chart)
    const change = (separateBy: string) => page.evaluate(mode => window.__visualUpdatePlot!({ separateBy: mode }), separateBy)
    await change('none')
    await expect(labels).toHaveCount(0)
    await change('series')
    await expect(labels).toHaveText(['Online', 'Retail'])
    await change('category')
    await expect(labels).toHaveText(['North', 'South'])
    await expect(chart.locator('.orbcharts-ScatterPlot-XYAxes .axis-title')).toHaveText(['Advertising', 'Sales'])
    if (renderer === 'svg') {
      await expect(chart.locator('.orbcharts-ScatterPlot-Point circle')).toHaveCount(10)
      await expect(chart.locator('.orbcharts-ScatterPlot-ConnectedLine path')).toHaveCount(4)
      await expect(chart.locator('.orbcharts-ScatterPlot-TrendLine line')).toHaveCount(2)
    }
    async function hit(i: number, x: number, y: number, name: string) {
      await expect(async () => {
        const point = await project(i, x, y)
        await page.mouse.move(point.x, point.y)
        await expect(tooltip).toContainText(name, { timeout: 400 })
        await expect(tooltip).toContainText(String(y), { timeout: 400 })
      }).toPass({ timeout: 5000 })
    }
    await hit(0, 15, 25, 'North')
    await hit(1, 20, 68, 'South')
    await page.mouse.move(0, 0)
    await page.evaluate(() => window.__visualUpdatePlot!({ visibleFilter: (d: { series: string }) => d.series === 'Retail' }))
    await expect(chart.locator('.orbcharts-ScatterPlot-PointLabel text')).toHaveCount(5)
    await hit(0, 25, 18, 'North')
    await hit(1, 35, 80, 'South')
    const center = await project(1, 40, 40)
    const left = await project(0, 40, 40)
    await page.mouse.move(center.x, center.y)
    await page.mouse.wheel(0, -300)
    await expect.poll(async () => (await project(1, 20, 40)).x).toBeLessThan(center.x - 100)
    await expect.poll(async () => Math.abs((await project(0, 40, 40)).x - left.x)).toBeLessThan(2)
    await change('none')
    await expect(labels).toHaveCount(0)
    await expect(chart.locator('.orbcharts-ScatterPlot-XYAxes-x__xAxis')).toHaveCount(1)
    expect(errors).toEqual([])
  })

  test('ScatterPlot leaves a category empty at the last frame ' + renderer, async ({ page }) => {
    await page.goto('/visual?case=scatter-category-frames&renderer=' + renderer)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    const chart = page.locator('[data-visual-chart]')
    const year = chart.locator('.orbcharts-ScatterPlot-FramePlayer text')
    const labels = chart.locator('.orbcharts-ScatterPlot-PanelLabel text')
    const before = await labels.last().boundingBox()
    await expect(year).toHaveText(['2022'])
    const point = await projection(chart)(1, 20, 68)
    const tooltip = chart.locator('.orbcharts-Tooltip-Tooltip__content')
    await page.mouse.move(point.x, point.y)
    await expect(tooltip).toContainText('South')
    await page.mouse.move(0, 0)
    await chart.getByRole('button', { name: 'Play', exact: true }).press('Enter')
    await expect(year).toHaveText(['2024'])
    await expect(labels).toHaveText(['North', 'South'])
    expect(await labels.last().boundingBox()).toEqual(before)
    if (renderer === 'svg') await expect(chart.locator('.orbcharts-ScatterPlot-Bubble circle')).toHaveCount(2)
    await page.mouse.move(point.x, point.y)
    await expect(tooltip).toBeHidden()
  })
}

for (const renderer of ['svg', 'canvas']) {
  test('ScatterPlot uses the third category slot even when there are only two series ' + renderer, async ({ page }) => {
    await page.goto('/visual?case=scatter-category-panels&renderer=' + renderer)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    const chart = page.locator('[data-visual-chart]')
    const project = projection(chart)
    const guide = chart.locator('.orbcharts-ScatterPlot-XYGuide__auxline')
    const tooltip = chart.locator('.orbcharts-Tooltip-Tooltip__content')
    const initialOffset = await page.evaluate(async () => {
      window.__visualUpdatePlot!({ container: { columns: 2, rows: 2, columnGap: 70 } })
      window.__visualSetData!([
        { series: 'Online', name: 'A', category: 'North', x: 80, y: 80 },
        { series: 'Retail', name: 'A', category: 'South', x: 15, y: 15 },
        { series: 'Online', name: 'A', category: 'West', x: 40, y: 40 }
      ])
      // Check the first painted frame, before the default viewport tween
      // could hide an axis drawn using the previous dataset's domain.
      for (let frame = 0; frame < 120; frame++) {
        await new Promise(requestAnimationFrame)
        const labels = document.querySelectorAll<SVGLineElement>('.orbcharts-ScatterPlot-PointLabel line')
        const axis = document.querySelectorAll('.orbcharts-ScatterPlot-XYAxes-x__xAxis')[2]
        if (!axis || labels.length !== 3) continue
        const tick = Array.from(axis.querySelectorAll<SVGGElement>('.tick')).find(t => t.textContent === '40')
        if (!tick) continue
        const anchor = labels[2]
        const point = new DOMPoint(anchor.x1.baseVal.value, anchor.y1.baseVal.value).matrixTransform(anchor.getScreenCTM()!)
        return Math.abs(tick.getScreenCTM()!.e - point.x)
      }
      throw new Error('Missing third panel or point label')
    })
    expect(initialOffset).toBeLessThan(1)
    await expect(chart.locator('.orbcharts-ScatterPlot-PanelLabel text')).toHaveText(['North', 'South', 'West'])
    await expect(chart.locator('.orbcharts-ScatterPlot-PointLabel text')).toHaveCount(3)
    const right = await project(1, 40, 40)
    const bottom = await project(2, 40, 40)
    await page.mouse.move(bottom.x, bottom.y)
    await expect(tooltip).toContainText('West')
    await expect(guide).toHaveCount(6)
    await page.mouse.move(right.x, bottom.y)
    await expect(guide).toHaveCount(0)
    await page.mouse.wheel(0, -300)
    await page.mouse.move((right.x + bottom.x) / 2, right.y)
    await expect(guide).toHaveCount(0)
    await page.mouse.wheel(0, -300)
    await page.waitForTimeout(300)
    expect((await project(1, 40, 40)).x).toBeCloseTo(right.x, 0)
  })

  test('Hexbin tooltips follow the first move between category panels ' + renderer, async ({ page }) => {
    await page.goto('/visual?case=scatter-category-hexbin&renderer=' + renderer)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    const chart = page.locator('[data-visual-chart]')
    const project = projection(chart)
    const tooltip = chart.locator('.orbcharts-Tooltip-Tooltip__content')
    for (const [i, x, y, title] of [[0, 15, 25, 'North'], [1, 20, 68, 'South']] as const) {
      const point = await project(i, x, y)
      await page.mouse.move(point.x, point.y)
      await expect(tooltip).toContainText(title)
      await expect(tooltip).toContainText(/Count\s*1/)
    }
  })
}
