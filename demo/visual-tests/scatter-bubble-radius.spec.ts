import { expect, test } from '@playwright/test'

for (const renderer of ['svg', 'canvas']) {
  test(`XY bubble zoom keeps its position timing and animates the on-screen radius (${renderer})`, async ({ page }) => {
    await page.goto(`/visual?case=scatter-bubble&renderer=${renderer}`)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    const trace = await page.locator('.orbcharts-ScatterPlot-Bubble').evaluate(async layer => {
      const ctx = layer.querySelector('canvas')?.getContext('2d')
      let circle: number[] | undefined
      if (ctx) {
        const clear = ctx.clearRect.bind(ctx)
        const ellipse = ctx.ellipse.bind(ctx)
        ctx.clearRect = (...args) => { circle = undefined; clear(...args) }
        ctx.ellipse = (...args) => { circle ??= args.slice(0, 4) as number[]; ellipse(...args) }
      }
      function read() {
        if (ctx) return circle
        const box = layer.querySelector('circle')?.getBoundingClientRect()
        if (box) return [box.x + box.width / 2, box.y + box.height / 2, box.width / 2, box.height / 2]
      }
      window.__visualSetData!([20, 40, 90].map(n => ({ id: String(n), series: 'A', x: n, y: n, z: n })))
      const zoom = (max: number, duration: number) => window.__visualUpdatePlot!({
        xScale: { scaleDomain: [0, max] }, yScale: { scaleDomain: [0, max] },
        styles: { transitionDuration: duration, transitionEase: 'easeLinear' }
      })
      zoom(100, 0)
      await new Promise(resolve => setTimeout(resolve, 800))
      const initial = read()!
      zoom(50, 800)
      const frames = []
      const start = performance.now()
      do {
        await new Promise(requestAnimationFrame)
        const frame = read()
        if (frame) frames.push({ t: performance.now() - start, frame })
      } while (performance.now() - start < 1400)
      window.__visualUpdatePlot!({ styles: { transitionDuration: 0 }, Bubble: { sizeFactor: 0.25 } })
      await new Promise(resolve => setTimeout(resolve, 100))
      return { initial, frames, immediate: read()! }
    })
    const final = trace.frames.at(-1)!.frame
    expect(trace.immediate[2]).toBeCloseTo(final[2] / 2, 1)
    for (const i of [0, 1, 2]) expect(Math.abs(trace.initial[i] - final[i])).toBeGreaterThan(3)
    const mid = trace.frames.find(({ t }) => t >= 400)!.frame
    expect(mid[0]).toBeCloseTo(final[0], 0)
    expect(mid[1]).toBeCloseTo(final[1], 0)
    expect(mid[2]).toBeGreaterThan(trace.initial[2] + 1)
    expect(mid[2]).toBeLessThan(final[2] - 1)
    for (const { frame } of trace.frames) {
      expect(Math.abs(frame[2] - frame[3])).toBeLessThan(0.5)
      expect(frame[2]).toBeGreaterThanOrEqual(trace.initial[2] - 0.5)
      expect(frame[2]).toBeLessThanOrEqual(final[2] + 0.5)
    }
  })
}
