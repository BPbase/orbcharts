import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  // 記錄 Canvas 實際畫出的橢圓，每次清除畫布就開始新的一幀。
  await page.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype
    const clear = proto.clearRect
    const ellipse = proto.ellipse
    proto.clearRect = function (...args) {
      if (this.canvas.closest('.orbcharts-GridPlot-CategoryBubble')) {
        this.canvas.dataset.bubbles = '[]'
        this.canvas.dataset.colors = '[]'
      }
      return clear.apply(this, args)
    }
    proto.ellipse = function (...args) {
      if (this.canvas.dataset.bubbles) {
        const circles = JSON.parse(this.canvas.dataset.bubbles)
        circles.push([...args.slice(0, 3), this.globalAlpha])
        const colors = JSON.parse(this.canvas.dataset.colors!)
        colors.push(this.fillStyle)
        this.canvas.dataset.colors = JSON.stringify(colors)
        this.canvas.dataset.bubbles = JSON.stringify(circles)
      }
      return ellipse.apply(this, args)
    }
  })
})

for (const renderer of ['svg', 'canvas']) {
  test(`CategoryBubble uses absolute unhighlightedOpacity (${renderer})`, async ({ page }) => {
    await page.goto(`/visual?case=categorical-bubble&renderer=${renderer}`)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    await page.evaluate(() => {
      window.__visualSetData!([
        { series: 'Alpha', category: 'a', value: 10 },
        { series: 'Beta', category: 'b', value: 20 }
      ])
      window.__visualUpdatePlot!({
        CategoryBubble: { opacityRange: [0.5, 0.5] },
        styles: { unhighlightedOpacity: 0.3, highlightEnterDuration: 100, highlightLeaveDuration: 200 }
      })
    })
    const layer = page.locator('.orbcharts-GridPlot-CategoryBubble')
    const marks = () => layer.evaluate(el => {
      const canvas = el.querySelector('canvas')
      if (canvas) return (JSON.parse(canvas.dataset.bubbles ?? '[]') as number[][])
        .map(([x, y, , opacity]) => ({ x, y, opacity }))
      return Array.from(el.querySelectorAll('rect.mark'), rect => ({
        x: Number(rect.getAttribute('x')) + Number(rect.getAttribute('width')) / 2,
        y: Number(rect.getAttribute('y')) + Number(rect.getAttribute('height')) / 2,
        opacity: Number(rect.getAttribute('opacity'))
      }))
    })
    const opacities = async () => (await marks()).sort((a, b) => a.x - b.x).map(m => m.opacity)
    await expect.poll(opacities).toEqual([0.5, 0.5])
    const [target] = (await marks()).sort((a, b) => a.x - b.x)
    const chart = (await page.locator('[data-visual-chart]').boundingBox())!
    await page.mouse.move(chart.x + target.x, chart.y + target.y)
    await expect.poll(opacities).toEqual([0.5, 0.3])
    await page.mouse.move(chart.x + chart.width + 5, chart.y + chart.height / 2)
    await expect.poll(opacities).toEqual([0.5, 0.5])
  })

  test(`分類泡泡區別缺值與零，支援圖例、提示與縮放 (${renderer})`, async ({ page }) => {
    await page.goto(`/visual?case=categorical-bubble&renderer=${renderer}`)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    await page.evaluate(() => window.__visualSetData!([
      { series: 'Alpha', category: 'c1', value: 10 },
      { series: 'Alpha', category: 'c2', value: 0 },
      { series: 'Alpha', category: 'c3', value: null },
      { series: 'Alpha', category: 'c4', value: 18 },
      { series: 'Beta', category: 'c3', value: 24 },
      { series: 'Beta', category: 'c4', value: 39 }
    ]))
    const layer = page.locator('.orbcharts-GridPlot-CategoryBubble')
    const circles = () => layer.evaluate(el => {
      const canvas = el.querySelector('canvas')
      if (canvas) return JSON.parse(canvas.dataset.bubbles ?? '[]') as number[][]
      return Array.from(el.querySelectorAll('rect.mark'), rect => {
        const radius = Number(rect.getAttribute('width')) / 2
        return [Number(rect.getAttribute('x')) + radius, Number(rect.getAttribute('y')) + radius, radius]
      })
    })
    const legend = page.locator('.orbcharts-Legend-Legend')
    await expect(legend).toContainText('Alpha')
    await expect(legend).toContainText('Beta')
    await expect.poll(async () => (await circles()).length).toBe(5)
    const colors = await layer.evaluate(el => {
      const canvas = el.querySelector('canvas')
      return canvas ? JSON.parse(canvas.dataset.colors!) as string[]
        : Array.from(el.querySelectorAll('rect.mark'), rect => rect.getAttribute('fill')!)
    })
    const swatches = await legend.locator('g').evaluateAll(groups => groups
      .filter(g => ['Alpha', 'Beta'].includes(g.querySelector(':scope > text')?.textContent?.trim() ?? ''))
      .map(g => g.querySelector('rect')?.getAttribute('fill')))
    expect(new Set(colors.map(c => c.toLowerCase()))).toEqual(new Set(swatches.map(c => c?.toLowerCase())))
    const before = (await circles()).sort((a, b) => a[0] - b[0])
    expect(before.filter(circle => circle[2] === 2)).toHaveLength(1)
    const chart = (await page.locator('[data-visual-chart]').boundingBox())!
    const x = chart.x + before[0][0], y = chart.y + before[0][1]
    const tooltip = page.locator('.orbcharts-Tooltip-Tooltip__content')
    await expect(async () => {
      await page.mouse.move(x - 1, y)
      await page.mouse.move(x, y)
      await expect(tooltip).toContainText('10', { timeout: 400 })
    }).toPass({ timeout: 8000 })
    await page.mouse.wheel(0, -700)
    await expect.poll(async () => (await circles()).length).toBeLessThan(5)
    await expect.poll(async () => Math.max(...(await circles()).map(c => c[2]))).toBeGreaterThan(before[0][2])

    await page.mouse.wheel(0, 700)
    await expect.poll(async () => (await circles()).length).toBe(5)
    // All five marks can be visible while the zoom-out is still moving them.
    // Start the next gesture's timing trace only after the previous center returns.
    await expect.poll(async () => {
      const [cx, cy] = (await circles()).sort((a, b) => a[0] - b[0])[0]
      return Math.hypot(cx - before[0][0], cy - before[0][1])
    }).toBeLessThan(0.1)
    await page.mouse.move(x, chart.y + chart.height / 2)
    await page.evaluate(() => window.__visualUpdatePlot!({ styles: { transitionDuration: 600, transitionEase: 'easeLinear' } }))
    for (const delta of [-700, 700]) {
      // The leftmost bubble stays in view and changes center and radius.
      const trace = layer.evaluate(async (el, delta) => {
        const canvas = el.querySelector('canvas')
        let wheeled = false
        let end = performance.now() + 5000
        window.addEventListener('wheel', () => {
          wheeled = true
          end = performance.now() + 1500
        }, { once: true, capture: true })
        const frames = []
        do {
          await new Promise(requestAnimationFrame)
          let first: number[]
          if (canvas) first = JSON.parse(canvas.dataset.bubbles!)[0]
          else {
            const rect = el.querySelector('rect.mark')!
            const r = Number(rect.getAttribute('width')) / 2
            first = [Number(rect.getAttribute('x')) + r, Number(rect.getAttribute('y')) + r, r]
          }
          frames.push({ wheeled, time: performance.now(), x: first[0], y: first[1], r: first[2] })
          if (frames.length === 1) el.setAttribute('data-trace-ready', String(delta))
        } while (performance.now() < end)
        return frames
      }, delta)
      // The wheel must follow a recorded baseline frame even on a busy browser.
      await expect(layer).toHaveAttribute('data-trace-ready', String(delta))
      await page.mouse.wheel(0, delta)
      const frames = await trace
      const first = frames.findLast(f => !f.wheeled)!, last = frames.at(-1)!
      const gestureFrames = frames.filter(f => f.wheeled)
      for (const key of ['x', 'y'] as const) {
        expect(Math.abs(last[key] - first[key])).toBeGreaterThan(1)
        const moving = gestureFrames.find(f => Math.abs(f[key] - first[key]) > 0.5)!
        const settled = gestureFrames.find(f => Math.abs(f[key] - last[key]) < 0.5)!
        expect(settled.time - moving.time).toBeLessThan(150)
        expect(frames.some(f => f.time > settled.time + 150 &&
          Math.abs(f.r - first.r) > 0.5 && Math.abs(last.r - f.r) > 0.5)).toBe(true)
      }
      if (delta < 0) expect((await circles()).length).toBeLessThan(5)
      else expect((await circles()).length).toBe(5)
    }
  })
}
