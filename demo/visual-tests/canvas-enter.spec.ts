import { expect, test } from '@playwright/test'
import type { RawData } from '@orbcharts/core'

for (const example of ['flow-sankey', 'flow-alluvial', 'set-venn', 'network-chord', 'network-arc-diagram']) {
  test(`${example} keeps existing Canvas marks visible and fades in additions`, async ({ page }) => {
    await page.goto(`/visual?case=${example}&renderer=canvas`)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    const results = await page.locator('[data-visual-chart] canvas').first().evaluate(async (canvas, example) => {
      const ctx = (canvas as HTMLCanvasElement).getContext('2d')!
      const labels = new Map<string, number[]>()
      const marks: number[] = []
      for (const method of ['fill', 'stroke'] as const) {
        ctx[method] = new Proxy(ctx[method], {
          apply(target, self, args) {
            marks.push(ctx.globalAlpha)
            return Reflect.apply(target, self, args)
          }
        })
      }
      const fillText = ctx.fillText.bind(ctx)
      ctx.fillText = (name, ...args) => {
        const samples = labels.get(name) ?? []
        samples.push(ctx.globalAlpha)
        labels.set(name, samples)
        fillText(name, ...args)
      }
      function setData(extra: boolean, value: number) {
        const rows: RawData = ['A','B', ...(extra ? ['C'] : [])].map(name => ({ id: name, name, series: name, value }))
        if (example === 'set-venn') rows.push({ id: 'ab', name: 'A & B', series: 'A & B', value: 2 })
        else {
          rows.push({ id: 'ab', name: 'ab', series: 'edge', source: 'A', target: 'B', value: 2 })
          if (extra) rows.push({ id: 'bc', name: 'bc', series: 'edge', source: 'B', target: 'C', value: 3 })
        }
        window.__visualSetData!(rows)
      }
      const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
      setData(false, 10)
      await wait(180)
      const baseline = Math.min(...marks.filter(n => n > 0))
      window.__visualUpdatePlot!({ styles: { transitionDuration: 800, transitionEase: 'easeLinear' } })
      await wait(950)
      labels.clear()
      marks.length = 0
      const chart = canvas.closest<HTMLElement>('[data-visual-chart]')!
      for (const width of [710, 630]) {
        chart.style.width = width + 'px'
        await wait(90)
      }
      const resize = [...marks]
      marks.length = 0
      setData(false, 16)
      await wait(90)
      const update = [...marks]
      marks.length = 0
      setData(true, 16)
      await wait(280)
      const first = [...(labels.get('C') ?? [])]
      const additions = [...marks]
      labels.delete('C')
      chart.style.width = '670px'
      setData(true, 20)
      await wait(950)
      return { baseline, resize, update, additions, old: labels.get('A') ?? [], first, rest: labels.get('C') ?? [] }
    }, example)
    for (const samples of [results.resize, results.update]) {
      expect(samples.length).toBeGreaterThan(0)
      expect(Math.min(...samples)).toBeGreaterThanOrEqual(results.baseline - 0.001)
    }
    expect(results.additions.some(alpha => alpha > 0 && alpha < results.baseline)).toBe(true)
    expect(results.old.length).toBeGreaterThan(0)
    expect(Math.min(...results.old)).toBe(1)
    expect(results.first.some(n => n > 0 && n < 1)).toBe(true)
    expect(Math.min(...results.rest)).toBeGreaterThanOrEqual(results.first.at(-1)! - 0.001)
    expect(results.rest.at(-1)).toBe(1)
  })
}
