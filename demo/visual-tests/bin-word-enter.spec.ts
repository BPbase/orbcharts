import { expect, test } from '@playwright/test'

for (const scenario of ['Hexbin', 'Words', 'Words without IDs'] as const) {
  for (const renderer of ['canvas', 'svg'] as const) {
    test(`${scenario} ${renderer} retains entry progress through re-layout`, async ({ page }) => {
      const hex = scenario === 'Hexbin'
      const prepend = scenario === 'Words without IDs'
      await page.goto(`/visual?case=${hex ? 'scatter-hexbin' : 'wordcloud-words'}&renderer=${renderer}`)
      await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
      const trace = await page.locator(hex ? '.orbcharts-ScatterPlot-Hexbin' : '.orbcharts-WordCloudPlot-Words').evaluate(async (el, { hex, prepend }) => {
        const chart = el.closest<HTMLElement>('[data-visual-chart]')!
        const ctx = el.querySelector('canvas')?.getContext('2d')
        const canvasMarks = new Map<string, number>()
        if (ctx) {
          const clear = ctx.clearRect.bind(ctx)
          ctx.clearRect = (...args) => { canvasMarks.clear(); clear(...args) }
          const text = ctx.fillText.bind(ctx)
          ctx.fillText = (word, ...args) => { canvasMarks.set(word, ctx.globalAlpha); text(word, ...args) }
          ctx.fill = new Proxy(ctx.fill, { apply(target, self, args) {
            canvasMarks.set(String(ctx.getTransform().e), ctx.globalAlpha)
            return Reflect.apply(target, self, args)
          } })
        }
        function read(): Record<string, number> {
          const marks = ctx ? [...canvasMarks] : Array.from(el.querySelectorAll<SVGGraphicsElement>(hex ? 'path' : 'text'), node => [
            hex ? String(node.transform.baseVal.getItem(0).matrix.e) : node.textContent!,
            Number(node.getAttribute('opacity'))
          ] as [string, number])
          if (!hex) return Object.fromEntries(marks)
          // Bins can change draw order after rebinning. A, C, B are ordered by x.
          marks.sort(([x], [y]) => Number(x) - Number(y))
          const names = marks.length === 3 ? ['A', 'C', 'B'] : ['A', 'B']
          return Object.fromEntries(marks.map(([, alpha], i) => [names[i], alpha]))
        }
        function data(extra: boolean, weight: number) {
          if (prepend) {
            const names = extra ? ['New', 'A', 'B'] : ['A', 'B']
            window.__visualSetData!(names.map(name => ({ name, series: 's', value: name === 'A' ? weight : 10 })))
            return
          }
          const rows = ['A', 'B', ...(extra ? ['C'] : [])].map((name, i) => ({
            id: name, name, series: 's', x: [10,90,50][i], y: [10,90,50][i], value: i === 0 ? weight : 10
          }))
          if (hex && weight > 20) rows.push({ ...rows[0], id: 'A2', name: 'A2' })
          window.__visualSetData!(rows)
        }
        async function sample(ms: number) {
          const frames = []
          const until = performance.now() + ms
          do { await new Promise(requestAnimationFrame); frames.push(read()) } while (performance.now() < until)
          return frames
        }
        data(false, 20)
        await sample(250)
        window.__visualUpdatePlot!({ styles: { transitionDuration: 900 } })
        await sample(1100)
        chart.style.width = '690px'
        const resize = await sample(140)
        chart.style.width = '625px'
        resize.push(...await sample(140))
        data(false, 25)
        const update = await sample(150)
        data(true, 25)
        const added = await sample(350)
        chart.style.width = '670px'
        data(true, 30)
        const interrupted = await sample(1100)
        return { resize, update, added, interrupted }
      }, { hex, prepend })
      for (const frame of [...trace.resize, ...trace.update, ...trace.added, ...trace.interrupted]) {
        expect(frame.A).toBe(1)
        expect(frame.B).toBe(1)
      }
      const newMark = prepend ? 'New' : 'C'
      expect(trace.added.some(f => f[newMark] > 0 && f[newMark] < 1)).toBe(true)
      const mid = trace.added.at(-1)![newMark]
      for (const frame of trace.interrupted) expect(frame[newMark]).toBeGreaterThanOrEqual(mid - 0.001)
      expect(trace.interrupted.at(-1)![newMark]).toBe(1)
    })
  }
}
