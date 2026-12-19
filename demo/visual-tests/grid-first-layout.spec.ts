import { expect, test } from '@playwright/test'

const cases = [
  ['grid-bar', 'GridPlot-CategoryAxis'],
  ['grid-multiple-bar', 'GridPlot-CategoryAxis'],
  ['range-candlestick', 'RangePlot-CategoryAxis'],
  ['scatter-bubble', 'ScatterPlot-XYAxes'],
  ['categorical-bubble', 'GridPlot-CategoryAxis'],
  ['ranked-bubble', 'RankPlot-CategoryAxis']
]

for (const [id, axis] of cases) {
  test(`${id} 首次繪製時已套用座標軸留白`, async ({ page }) => {
    await page.addInitScript(axis => {
      const fill = CanvasRenderingContext2D.prototype.fill
      CanvasRenderingContext2D.prototype.fill = function (...args: unknown[]) {
        const chart = this.canvas.closest('[data-visual-chart]')
        if (chart && !chart.hasAttribute('data-first-origin')) {
          const group = chart.querySelector('.orbcharts-' + axis)
          chart.setAttribute('data-first-origin', group?.getAttribute('transform') ?? '')
        }
        return Reflect.apply(fill, this, args)
      }
    }, axis)

    await page.goto(`/visual?case=${id}&renderer=canvas`)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    const chart = page.locator('[data-visual-chart]')
    const origin = await chart.locator('.orbcharts-' + axis).getAttribute('transform')
    expect(origin).toBeTruthy()
    await expect(chart).toHaveAttribute('data-first-origin', origin!)
  })
}

for (const [id, axis] of [['grid-bar', 'GridPlot-CategoryAxis'], ['scatter-point', 'ScatterPlot-XYAxes']]) {
  for (const renderer of ['svg', 'canvas']) {
    test(`${id} ${renderer} 在留白佔滿繪圖區後可恢復繪製`, async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      page.on('console', message => {
        if (message.type() === 'error') errors.push(message.text())
      })
      await page.goto(`/visual?case=${id}&renderer=${renderer}`)
      await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
      const chart = page.locator('[data-visual-chart]')
      const axisGroup = chart.locator('.orbcharts-' + axis)
      const origin = await axisGroup.getAttribute('transform')
      const layer = chart.locator(id === 'grid-bar' ? '.orbcharts-GridPlot-Bar' : '.orbcharts-ScatterPlot-Point')
      // Verify the data layer. Tick text can rasterize differently after a D3
      // transition even when its final position differs by less than 0.001 px.
      const graphics = () => layer.evaluate(group => {
        const canvas = group.querySelector('canvas')
        if (canvas) return canvas.toDataURL()
        return Array.from(group.querySelectorAll('circle, rect[cursor]'), mark => {
          const { x, y, width, height } = mark.getBoundingClientRect()
          return [x, y, width, height].map(value => Number(value.toFixed(3)))
        })
      })
      const before = await graphics()
      if (Array.isArray(before)) expect(before.length).toBeGreaterThan(0)
      await page.evaluate(() => window.__visualUpdatePlot!({ styles: { padding: { left: '100%', top: '100%' } } }))
      await expect(axisGroup).not.toHaveAttribute('transform', origin!)
      await page.evaluate(() => window.__visualUpdatePlot!({ styles: { padding: { left: 20, top: 20 } } }))
      await expect(axisGroup).toHaveAttribute('transform', origin!)
      await expect.poll(graphics).toEqual(before)
      expect(errors).toEqual([])
    })
  }
}

for (const renderer of ['svg', 'canvas']) {
  test(`grid-line ${renderer} 第一幀使用最後的資料座標系`, async ({ page }) => {
    await page.addInitScript(() => {
      const matrices = new Set<string>()
      Reflect.set(window, '__lineMatrices', matrices)
      function record(m: DOMMatrix) {
        matrices.add([m.a, m.b, m.c, m.d, m.e, m.f].map(n => n.toFixed(3)).join(','))
      }
      function sampleSvg() {
        const path = document.querySelector<SVGPathElement>('.orbcharts-GridPlot-Line path[class*="__path"]')
        const group = path?.parentElement as SVGGraphicsElement | undefined
        const matrix = group?.getCTM()
        if (matrix && getComputedStyle(group!).visibility === 'visible') record(matrix)
        requestAnimationFrame(sampleSvg)
      }
      requestAnimationFrame(sampleSvg)
      const moveTo = CanvasRenderingContext2D.prototype.moveTo
      CanvasRenderingContext2D.prototype.moveTo = function (x, y) {
        if (this.canvas.closest('.orbcharts-GridPlot-Line')) record(this.getTransform())
        moveTo.call(this, x, y)
      }
    })
    await page.goto(`/visual?case=grid-line&renderer=${renderer}`)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    const matrices = await page.evaluate(() => Array.from(Reflect.get(window, '__lineMatrices') as Set<string>))
    expect(matrices).toHaveLength(1)
  })
}

test('堆疊圖的長標題與刻度在首次顯示前完成試排', async ({ page }) => {
  await page.addInitScript(() => {
    const origins = new Set<string>()
    Reflect.set(window, '__visibleAxisOrigins', origins)
    function sample() {
      const axis = document.querySelector('.orbcharts-GridPlot-StackedValueAxis')
      const origin = axis?.getAttribute('transform')
      if (axis?.querySelector('.tick') && origin && getComputedStyle(axis).visibility === 'visible') {
        origins.add(origin)
      }
      requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  })
  await page.goto('/visual?case=grid-stacked-bar&renderer=svg&axisTitles')
  await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
  const axis = page.locator('.orbcharts-GridPlot-StackedValueAxis')
  await expect(axis.getByText('Total revenue (USD thousands)')).toBeVisible()
  const origin = await axis.getAttribute('transform')
  expect(origin).toBeTruthy()
  expect(await page.evaluate(() => [...Reflect.get(window, '__visibleAxisOrigins')])).toEqual([origin])
})

test('GridPlot SVG 分面不從試排的座標系進場', async ({ page }) => {
  await page.addInitScript(() => {
    function sample() {
      const bar = document.querySelector<SVGRectElement>('.orbcharts-GridPlot-Bar rect[cursor]')
      if (!bar || getComputedStyle(bar).visibility !== 'visible') return requestAnimationFrame(sample)
      const m = (bar.parentNode as SVGGElement).getCTM()!
      bar.setAttribute('data-first-matrix', JSON.stringify([m.a, m.d, m.e, m.f]))
    }
    requestAnimationFrame(sample)
  })
  await page.goto('/visual?case=grid-multiple-bar&renderer=svg')
  await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
  const bar = page.locator('.orbcharts-GridPlot-Bar rect[data-first-matrix]')
  const { first, last } = await bar.evaluate(el => {
    const m = (el.parentNode as SVGGElement).getCTM()!
    return { first: JSON.parse(el.getAttribute('data-first-matrix')!), last: [m.a, m.d, m.e, m.f] }
  })
  last.forEach((value, i) => expect(value).toBeCloseTo(first[i], 3))
})
