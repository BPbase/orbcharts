import { expect, test } from '@playwright/test'

for (const renderer of ['svg', 'canvas'] as const) {
  test(`StackedBar continues the visible segment across consecutive resizes (${renderer})`, async ({ page }) => {
    await page.addInitScript(() => {
      const roundRect = CanvasRenderingContext2D.prototype.roundRect
      CanvasRenderingContext2D.prototype.roundRect = function (x, y, width, height, radii) {
        if (this.canvas.closest('.orbcharts-GridPlot-StackedBar')) {
          this.canvas.dataset.lastSegment = JSON.stringify([x, y, width, height])
        }
        return roundRect.call(this, x, y, width, height, radii)
      }
    })
    await page.goto(`/visual?case=grid-stacked-bar&renderer=${renderer}`)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    if (renderer === 'canvas') {
      await page.evaluate(() => window.__visualUpdatePlot!({ StackedBar: { barRadius: 1 } }))
    }
    const layer = page.locator('.orbcharts-GridPlot-StackedBar')
    await expect.poll(() => layer.evaluate(el => !!(el.querySelector('canvas')?.dataset.lastSegment
      || el.querySelector('rect[fill][width]')))).toBe(true)
    const traces = await layer.evaluate(async el => {
      const chart = el.closest<HTMLElement>('[data-visual-chart]')!
      const canvas = el.querySelector('canvas')
      const rect = Array.from(el.querySelectorAll('rect[fill]')).at(-1)
      const read = (): number[] => canvas ? JSON.parse(canvas.dataset.lastSegment!)
        : ['x', 'y', 'width', 'height'].map(attr => Number(rect!.getAttribute(attr)))
      const sampleUntil = async (condition: (frame: number[]) => boolean) => {
        const frames: number[][] = []
        const start = performance.now()
        do {
          await new Promise(requestAnimationFrame)
          frames.push(read())
        } while (!condition(frames[frames.length - 1]) && performance.now() - start < 2200)
        return frames
      }
      window.__visualUpdatePlot!({ styles: { transitionDuration: 1600 } })
      const initial = read()
      chart.style.width = '940px'
      chart.style.height = '640px'
      const first = await sampleUntil(frame => frame.every((n, i) => n > initial[i] + 1))
      const mid = first[first.length - 1]
      chart.style.width = '1080px'
      chart.style.height = '780px'
      const second = await sampleUntil(() => false)
      return { initial, first, mid, second }
    })
    const final = traces.second[traces.second.length - 1]
    for (let i = 0; i < 4; i++) {
      expect(traces.mid[i]).toBeGreaterThan(traces.initial[i] + 1)
      expect(final[i]).toBeGreaterThan(traces.mid[i] + 1)
      expect(Math.min(...traces.first.map(f => f[i]))).toBeGreaterThanOrEqual(traces.initial[i] - 0.1)
      expect(Math.min(...traces.second.map(f => f[i]))).toBeGreaterThanOrEqual(traces.mid[i] - 0.1)
      expect(traces.second.some(f => f[i] > traces.mid[i] + 0.1 && f[i] < final[i] - 0.1)).toBe(true)
    }
  })
}
