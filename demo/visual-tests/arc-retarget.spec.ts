import { expect, test } from '@playwright/test'
import type { RawData } from '@orbcharts/core'

for (const [layer, renderer] of [['Rose', 'svg'], ['Sunburst', 'svg'], ['Sunburst', 'canvas']] as const) {
  for (const change of ['data', 'size', 'params'] as const) {
    test(`${layer} ${renderer} continues an interrupted ${change} transition`, async ({ page }) => {
      if (renderer === 'canvas') await page.addInitScript(() => {
        const proto = CanvasRenderingContext2D.prototype
        const clear = proto.clearRect, arc = proto.arc
        proto.clearRect = function (...args) {
          delete this.canvas.dataset.firstArc
          clear.apply(this, args)
        }
        proto.arc = function (x, y, radius, start, end, ccw) {
          if (!this.canvas.dataset.firstArc) this.canvas.dataset.firstArc = JSON.stringify([radius, end - start])
          arc.call(this, x, y, radius, start, end, ccw)
        }
      })
      const rose = layer === 'Rose'
      await page.goto(`/visual?case=${rose ? 'partition-rose' : 'hierarchy-sunburst'}&renderer=${renderer}`)
      await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
      const result = await page.locator(`.orbcharts-${rose ? 'PartitionPlot' : 'HierarchyPlot'}-${layer}`).evaluate(async (el, { layer, change }) => {
        const chart = el.closest<HTMLElement>('[data-visual-chart]')!
        const data = (count: number): RawData => {
          const children = ['A','B','C','D'].slice(0, count).map((name, i) => ({
            id: name, name, series: name, parent: 'root', value: 8 - i
          }))
          return layer === 'Rose' ? children : [{ id: 'root', name: 'root', value: null }, ...children]
        }
        window.__visualUpdatePlot!({ [layer]: { padAngle: 0, outerRadius: 0.9 } })
        window.__visualSetData!(data(2))
        const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
        await pause(150)
        window.__visualUpdatePlot!({ styles: { transitionDuration: 1200, transitionEase: 'easeLinear' } })
        const read = () => {
          const canvas = el.querySelector('canvas')
          if (canvas) return JSON.parse(canvas.dataset.firstArc ?? '[0,0]') as number[]
          const path = el.querySelector('path')?.getAttribute('d') ?? ''
          // The first sector starts at twelve o'clock, with padding and rounded corners disabled.
          const match = /A([\d.]+),[\d.]+,0,[01],1,([-\d.]+),([-\d.]+)/.exec(path)
          if (!match) return [0, 0]
          const angle = Math.atan2(+match[2], -Number(match[3]))
          return [+match[1], angle < 0 ? angle + Math.PI * 2 : angle]
        }
        const update = (step: number) => {
          if (change === 'params') window.__visualUpdatePlot!({ [layer]: { outerRadius: step === 1 ? 0.45 : 0.95 } })
          if (change === 'size') chart.style.height = (step === 1 ? 320 : 600) + 'px'
          if (change === 'data') window.__visualSetData!(data(step === 1 ? 4 : 3))
        }
        const initial = read()
        update(1)
        await pause(90)
        const early = read()
        await pause(260)
        const mid = read()
        update(2)
        const samples = []
        const end = performance.now() + 130
        do { await new Promise(requestAnimationFrame); samples.push(read()) } while (performance.now() < end)
        await pause(1350)
        return { initial, early, mid, samples, final: read() }
      }, { layer, change })
      const dimension = change === 'data' ? 1 : 0
      const { initial, mid, samples, final } = result
      expect(initial[0]).toBeGreaterThan(20)
      for (const i of [0, 1]) expect(Math.abs(result.early[i] - initial[i])).toBeLessThan(initial[i] * 0.15)
      expect(mid[dimension]).toBeLessThan(initial[dimension] * 0.98)
      // Two sectors become three. Sunburst weights the sectors by 8, 7 and 6.
      if (change === 'data') {
        const angle = rose ? 2 * Math.PI / 3 : 2 * Math.PI * 8 / 21
        expect(final[1]).toBeCloseTo(angle, 2)
      } else if (change === 'params') {
        expect(final[0]).toBeCloseTo(initial[0] * 0.95 / 0.9, 1)
      } else {
        expect(final[0]).toBeGreaterThan(initial[0])
      }
      for (const frame of samples) {
        for (const i of [0, 1]) expect(Math.abs(frame[i] - mid[i])).toBeLessThan(initial[i] * 0.12)
      }
      expect(Math.abs(samples[0][dimension] - final[dimension])).toBeGreaterThan(initial[dimension] * 0.025)
    })
  }
}
