import { expect, test } from '@playwright/test'

for (const renderer of ['svg', 'canvas']) {
  test(`sparse Bar groups center with uniform width and keep real zero slots (${renderer})`, async ({ page }) => {
    await page.addInitScript(() => {
      const proto = CanvasRenderingContext2D.prototype
      const clear = proto.clearRect
      const round = proto.roundRect
      proto.clearRect = function (...args) {
        if (this.canvas.closest('.orbcharts-GridPlot-Bar')) this.canvas.dataset.bars = '[]'
        return clear.apply(this, args)
      }
      proto.roundRect = function (x, y, w, h, radii) {
        if (this.canvas.dataset.bars) {
          const matrix = this.getTransform()
          const center = matrix.transformPoint({ x: x + w / 2, y }).x / devicePixelRatio
          const bars = JSON.parse(this.canvas.dataset.bars)
          bars.push([this.canvas.getBoundingClientRect().left + center, matrix.a * w / devicePixelRatio, h])
          this.canvas.dataset.bars = JSON.stringify(bars)
        }
        return round.call(this, x, y, w, h, radii)
      }
    })
    await page.goto(`/visual?case=grid-bar&renderer=${renderer}`)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    await page.evaluate(() => {
      window.__visualUpdatePlot!({ Bar: { barRadius: 1 } })
      window.__visualSetData!([
        { category: 'Full', series: 'A', value: 8 }, { category: 'Full', series: 'B', value: 7 },
        { category: 'Full', series: 'C', value: 5 }, { category: 'Pair', series: 'A', value: 0 },
        { category: 'Pair', series: 'C', value: 6 }, { category: 'Solo', series: 'C', value: 4 }
      ])
    })
    const measure = () => page.evaluate(() => {
      const layer = document.querySelector('.orbcharts-GridPlot-Bar')!
      const canvas = layer.querySelector('canvas')
      const bars: number[][] = canvas ? JSON.parse(canvas.dataset.bars ?? '[]') :
        Array.from(layer.querySelectorAll<SVGRectElement>('rect[fill]'), rect => {
          const box = rect.getBoundingClientRect()
          return [box.x + box.width / 2, box.width, box.height]
        })
      const ticks = Array.from(document.querySelectorAll<SVGTextElement>('.orbcharts-GridPlot-CategoryAxis .tick text'))
      const centers = ['Full', 'Pair', 'Solo'].map(name => {
        const text = ticks.find(t => t.textContent === name)
        if (!text) return NaN
        return text.closest<SVGGElement>('.tick')!.getScreenCTM()!.e
      })
      return { bars: bars.sort((a, b) => a[0] - b[0]), centers }
    })
    await expect.poll(async () => (await measure()).bars.length).toBe(6)
    await expect(async () => {
      const { bars, centers } = await measure()
      expect(bars).toHaveLength(6)
      expect(Math.max(...bars.map(b => b[1])) - Math.min(...bars.map(b => b[1]))).toBeLessThan(0.01)
      expect(bars[3][2]).toBe(0)
      expect(bars[4][2]).toBeGreaterThan(0)
      const midpoints = [(bars[0][0] + bars[2][0]) / 2, (bars[3][0] + bars[4][0]) / 2, bars[5][0]]
      for (const [i, center] of midpoints.entries()) expect(Math.abs(center - centers[i])).toBeLessThan(1)
    }).toPass({ timeout: 5000 })
    const { bars, centers } = await measure()
    await page.evaluate(() => window.__visualUpdatePlot!({ Bar: { groupLayout: 'fixed', barRadius: 1 } }))
    await expect.poll(async () => ((await measure()).bars[5]?.[0] ?? -Infinity) - centers[2]).toBeGreaterThan(bars[0][1] * 0.9)
  })
}
