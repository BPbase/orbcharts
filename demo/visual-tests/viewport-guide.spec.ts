import { expect, test } from '@playwright/test'

for (const renderer of ['svg', 'canvas']) {
  for (const [chart, mark] of [['scatter-bubble', 'Bubble'], ['scatter-trend-line', 'Point']]) {
    test(`${mark} interpolates the auto Y extent on wheel zoom in and out (${renderer})`, async ({ page }) => {
      await page.goto(`/visual?case=${chart}&renderer=${renderer}`)
      await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
      const layer = page.locator(`.orbcharts-ScatterPlot-${mark}`)
      await layer.evaluate(el => {
        const ctx = el.querySelector('canvas')?.getContext('2d')
        if (ctx) {
          let first = true
          const clear = ctx.clearRect.bind(ctx), ellipse = ctx.ellipse.bind(ctx)
          ctx.clearRect = (...args) => { first = true; clear(...args) }
          ctx.ellipse = (...args) => {
            if (first) el.setAttribute('data-y', String(args[1]))
            first = false
            ellipse(...args)
          }
        }
        window.__visualSetData!([[0.5, 1], [0.55, 2], [0, 3], [1, 10]].map(([x, y]) => ({ id: String(x), x, y, z: 1 })))
        window.__visualUpdatePlot!({ styles: { viewportTransitionDuration: 700, transitionDuration: 0 } })
      })
      await page.waitForTimeout(900)
      const box = (await page.locator('[data-visual-chart]').boundingBox())!
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
      for (const delta of [-450, 450]) {
        const trace = layer.evaluate(async el => {
          const ys = [], start = performance.now()
          do {
            const rect = el.querySelector('circle')?.getBoundingClientRect()
            ys.push(rect ? rect.y + rect.height / 2 : Number(el.getAttribute('data-y')))
            await new Promise(requestAnimationFrame)
          } while (performance.now() - start < 1200)
          return ys
        })
        await page.waitForTimeout(70)
        await page.mouse.wheel(0, delta)
        const ys = await trace
        const a = ys[0], b = ys.at(-1)!
        expect(Math.abs(b - a)).toBeGreaterThan(30)
        const progress = ys.map(y => (y - a) / (b - a))
        expect(progress.some(p => p > 0.15 && p < 0.45)).toBe(true)
        expect(progress.some(p => p > 0.55 && p < 0.85)).toBe(true)
      }
    })
  }
}

test('XYGuide follows both coordinates while XZoom captures the drag', async ({ page }) => {
  await page.goto('/visual?case=scatter-bubble&renderer=svg')
  await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
  await page.evaluate(() => window.__visualUpdatePlot!({ styles: { viewportTransitionDuration: 1500 } }))
  await page.mouse.move(300, 200)
  const lines = page.locator('.orbcharts-ScatterPlot-XYGuide line')
  await expect(lines).toHaveCount(2)
  await page.mouse.down()
  for (const [x, y] of [[350, 240], [310, 220]]) {
    await page.mouse.move(x, y)
    await expect.poll(async () => lines.evaluateAll((nodes, [x,y]) =>
      Math.max(Math.abs(nodes[0].getBoundingClientRect().x - x), Math.abs(nodes[1].getBoundingClientRect().y - y)), [x,y]),
    { timeout: 400, intervals: [15] }).toBeLessThan(1)
  }
  await page.mouse.up()
})

for (const renderer of ['svg', 'canvas']) {
  for (const kind of ['grid-continuous-time', 'network-bubble']) {
    test(`${kind} interpolates vertical wheel movement (${renderer})`, async ({ page }) => {
      const network = kind === 'network-bubble'
      await page.goto(`/visual?case=${kind}&renderer=${renderer}`)
      await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
      const layer = page.locator(network ? '.orbcharts-NetworkPlot-ForceDirectedBubble' : '.orbcharts-GridPlot-Point')
      await layer.evaluate((el, network) => {
        const ctx = el.querySelector('canvas')?.getContext('2d')
        if (ctx) {
          const clear = ctx.clearRect.bind(ctx), arc = ctx.arc.bind(ctx)
          let first = true
          ctx.clearRect = (...args) => { first = true; clear(...args) }
          ctx.arc = (...args) => {
            if (first) el.setAttribute('data-y', String(ctx.getTransform().f))
            first = false
            arc(...args)
          }
        }
        window.__visualUpdatePlot!({ ...(!network && { direction: 'left-right' }), styles: { viewportTransitionDuration: 700 } })
      }, network)
      await page.waitForTimeout(850)
      await page.mouse.move(380, 250)
      for (const delta of [-350, 350]) {
        const trace = layer.evaluate(async (el, network) => {
          const ys = [], start = performance.now()
          do {
            const mark = el.querySelector<SVGGraphicsElement>(network ? '[class$="__zoom-area"]' : 'circle')
            ys.push(mark ? mark.getScreenCTM()!.f : Number(el.getAttribute('data-y')))
            await new Promise(requestAnimationFrame)
          } while (performance.now() - start < 1100)
          return ys
        }, network)
        await page.waitForTimeout(50)
        await page.mouse.wheel(0, delta)
        const ys = await trace
        const a = ys[0], b = ys.at(-1)!
        expect(Math.abs(b - a)).toBeGreaterThan(10)
        expect(ys.filter(y => (y - a) / (b - a) > 0.1 && (y - a) / (b - a) < 0.9).length).toBeGreaterThan(2)
      }
    })
  }
}

for (const [chart, plugin] of [['grid-continuous-time', 'GridPlot'], ['range-candlestick', 'RangePlot']]) {
  test(`${plugin} guide and label snap to a category without a viewport tween`, async ({ page }) => {
    await page.goto(`/visual?case=${chart}&renderer=canvas`)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    await page.evaluate(() => window.__visualUpdatePlot!({ styles: { viewportTransitionDuration: 1500 } }))
    const guide = page.locator(`.orbcharts-${plugin}-CategoryGuide`)
    const positions = () => guide.evaluate(el => {
      const line = el.querySelector('line'), label = el.querySelector<SVGGraphicsElement>('[class$="__label-box"]')
      return [line?.getBoundingClientRect().x, label?.getScreenCTM()?.e]
    })
    await page.mouse.move(130, 200)
    await expect(guide.locator('line')).toHaveCount(1)
    const before = await positions()
    await page.mouse.move(690, 200)
    await expect.poll(async () => (await positions()).every((p, i) => Number(p) - Number(before[i]) > 250),
      { timeout: 400, intervals: [16] }).toBe(true)
    const snapped = await positions()
    await page.waitForTimeout(350)
    expect(await positions()).toEqual(snapped)
  })
}
