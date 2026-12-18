import { expect, test } from '@playwright/test'

const cases = {
  'grid-bar': ['CategoryAxis', 'ValueAxis'],
  'grid-stacked-bar': ['StackedValueAxis'],
  'range-bar': ['CategoryAxis', 'ValueAxis'],
  'ranked-bubble': ['CategoryAxis', 'RankAxis'],
  'scatter-bubble': ['XYAxes.xAxis', 'XYAxes.yAxis'],
  'scatter-hexbin': ['XYAxes.xAxis', 'XYAxes.yAxis'],
  'matrix-heatmap': ['SeriesAxis', 'CategoryAxis'],
  'distribution-histogram': ['ValueAxis'],
  'timeline-gantt': ['TimeAxis'],
  'polar-radar': ['PolarAxis'],
  'racing-bar': ['ValueAxis', 'SeriesLabel'],
  'racing-line': ['RacingAxes.xAxis', 'RacingAxes.yAxis']
}

for (const [id, axes] of Object.entries(cases)) {
  test(`${id} updates and clears its axis titles`, async ({ page }) => {
    await page.goto(`/visual?case=${id}&renderer=svg`)
    await page.waitForFunction(() => !!window.__visualUpdatePlot)
    for (const path of axes) {
      const [layer, axis] = path.split('.')
      const setTitle = (title: string) => page.evaluate(({ layer, axis, title }) => {
        const params = { title, titleOffset: [2, 1], titleColorType: 'data' }
        window.__visualUpdatePlot!({ [layer]: axis ? { [axis]: params } : params })
      }, { layer, axis, title })
      const text = page.locator('svg').getByText(path, { exact: true }).first()
      await setTitle(path)
      await expect(text).toBeVisible()
      await expect(text).toHaveCSS('font-weight', '700')
      const centered = ['matrix-heatmap', 'distribution-histogram', 'timeline-gantt', 'polar-radar'].includes(id)
        || id === 'racing-bar' && layer === 'ValueAxis'
      const horizontal = layer === 'CategoryAxis' || axis === 'xAxis'
      await expect(text).toHaveAttribute('text-anchor', centered ? 'middle' : horizontal ? 'end' : 'start')
      await expect(text).toHaveAttribute('transform', id === 'matrix-heatmap' && layer === 'SeriesAxis'
        ? /rotate\(-90\)/ : /rotate\(0\)/)
      await expect(text).toHaveCSS('fill', id === 'matrix-heatmap' ? 'rgb(126, 166, 224)' : 'rgb(78, 121, 167)')
      await page.evaluate(({ layer, axis }) => {
        const options = { titlePosition: 'center', titleRotate: -30, titleTextAnchor: 'end', titlePadding: 12 }
        window.__visualUpdatePlot!({ [layer]: axis ? { [axis]: options } : options })
      }, { layer, axis })
      await expect(text).toHaveAttribute('transform', /rotate\(-30\)/)
      await expect(text).toHaveAttribute('text-anchor', 'end')
      await setTitle('')
      await expect(text).toHaveCount(0)
    }
  })
}

test('MatrixPlot offsets only the requested title in chart pixels', async ({ page }) => {
  await page.goto('/visual?case=matrix-heatmap&renderer=canvas')
  await page.waitForFunction(() => !!window.__visualUpdatePlot)
  const titles = page.locator('.orbcharts-MatrixPlot-SeriesAxis text.axis-title')
  await expect(titles).toHaveCount(0)
  await page.evaluate(() => window.__visualUpdatePlot!({
    styles: { padding: { top: 100, left: 100, bottom: 100, right: 100 } },
    SeriesAxis: { title: 'Sales channel' }
  }))
  await expect(titles).toBeVisible()
  const before = (await titles.boundingBox())!
  await page.evaluate(() => window.__visualUpdatePlot!({ SeriesAxis: { titleOffset: [9, 5] } }))
  await expect.poll(async () => {
    const after = (await titles.boundingBox())!
    return [Math.round(after.x - before.x), Math.round(after.y - before.y)]
  }).toEqual([9, 5])
  await expect(page.locator('.orbcharts-MatrixPlot-CategoryAxis text.axis-title')).toHaveCount(0)
})

for (const renderer of ['svg', 'canvas']) {
  test('GridPlot title anchors, hidden ticks and physical ends ' + renderer, async ({ page }) => {
    await page.goto('/visual?case=grid-bar&renderer=' + renderer)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    const patch = (params: Record<string, unknown>) => page.evaluate(p => window.__visualUpdatePlot!(p), params)
    const value = page.locator('.orbcharts-GridPlot-ValueAxis text.axis-title')
    const category = page.locator('.orbcharts-GridPlot-CategoryAxis text.axis-title')
    await patch({
      styles: { viewportTransitionDuration: 0, padding: { left: 112, right: 112, top: 110, bottom: 110 } },
      ValueAxis: { title: 'Revenue' }, CategoryAxis: { title: 'Quarter' }
    })
    await expect(value).toHaveAttribute('text-anchor', 'start')
    await expect(value).toHaveAttribute('transform', /rotate\(0\)/)
    await expect(value).toHaveCSS('font-weight', '700')
    const start = (await value.boundingBox())!
    const end = (await category.boundingBox())!
    expect(start.x).toBeLessThan(end.x)
    expect(start.y).toBeLessThan(end.y)
    const label = (await page.locator('.orbcharts-GridPlot-CategoryAxis .tick text').last().boundingBox())!
    await expect(category).toHaveAttribute('text-anchor', 'end')
    expect(Math.abs(end.y - label.y - label.height - 8)).toBeLessThanOrEqual(1)
    const chart = (await page.locator('[data-visual-chart]').boundingBox())!
    expect(Math.abs(end.x + end.width - (chart.x + chart.width - 112))).toBeLessThanOrEqual(1)
    await patch({ ValueAxis: { titleOffset: [7, 5] }, CategoryAxis: { titleOffset: [7, 5] } })
    await expect.poll(async () => {
      const a = (await value.boundingBox())!, b = (await category.boundingBox())!
      return [a.x - start.x, a.y - start.y, b.x - end.x, b.y - end.y].map(Math.round)
    }).toEqual([7, -5, 7, 5])
    await patch({ direction: 'right-left', categoryScale: { reverse: true },
      CategoryAxis: { titleOffset: [0, 0], tickTextVisible: false },
      ValueAxis: { titleOffset: [0, 0], tickTextVisible: false } })
    await expect.poll(async () => {
      const a = (await value.boundingBox())!, b = (await category.boundingBox())!
      return Math.abs(a.x - start.x) <= 1 && b.x > start.x && b.y > a.y + a.height
    }).toBe(true)
    await patch({ CategoryAxis: { titlePosition: 'start' }, ValueAxis: { titlePosition: 'end' } })
    await expect.poll(async () => {
      const a = (await value.boundingBox())!, b = (await category.boundingBox())!
      return Math.abs(b.x - (chart.x + chart.width - 112)) <= 1 && b.y + b.height + 7 <= a.y
    }).toBe(true)
    await patch({ ValueAxis: { titlePosition: 'center' }, CategoryAxis: { titlePosition: 'center' } })
    await expect(value).toHaveAttribute('text-anchor', 'middle')
    await expect(category).toHaveAttribute('transform', /rotate\(90\)/)
    await patch({ CategoryAxis: { titlePosition: 'auto', titleTextAnchor: 'end' } })
    await expect(category).toHaveAttribute('text-anchor', 'end')
    await expect(category).toHaveAttribute('transform', /rotate\(0\)/)
  })

  for (const [id, axis] of [['grid-horizontal-bar', 'ValueAxis'], ['grid-stacked-bar', 'StackedValueAxis']]) {
    test(`GridPlot ${axis} titles follow the physical corner ${renderer}`, async ({ page }) => {
      await page.goto(`/visual?case=${id}&axisTitles=auto&renderer=${renderer}`)
      await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
      const category = page.locator('.orbcharts-GridPlot-CategoryAxis text.axis-title')
      const value = page.locator('.orbcharts-GridPlot-' + axis + ' text.axis-title')
      // Direction from the numeric title to the category title, in screen coordinates.
      const diagonal = async () => {
        const a = (await value.boundingBox())!, b = (await category.boundingBox())!
        return [Math.sign(b.x - a.x), Math.sign(b.y - a.y)]
      }
      await expect.poll(diagonal).toEqual([axis === 'ValueAxis' ? -1 : 1, 1])
      for (const [direction, opposite, dx, dy] of [
        ['left-right', false, -1, 1], ['left-right', true, -1, -1],
        ['right-left', true, 1, -1], ['right-left', false, 1, 1],
        ['top-down', false, 1, -1], ['top-down', true, -1, -1],
        ['bottom-up', true, -1, 1], ['bottom-up', false, 1, 1]
      ] as const) {
        await page.evaluate(params => window.__visualUpdatePlot!(params), {
          direction, [axis]: { opposite }, categoryScale: { reverse: true }, styles: { viewportTransitionDuration: 0 }
        })
        await expect.poll(diagonal).toEqual([dx, dy])
      }
    })
  }

  test('GridPlot dual titles rotate outwards and measure padding ' + renderer, async ({ page }) => {
    await page.goto('/visual?case=grid-fold-dual-axis&renderer=' + renderer)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    const patch = (data: Record<string, unknown>, index = 0) =>
      page.evaluate(({ data, index }) => window.__visualUpdatePlot!({ ValueAxis: data }, index), { data, index })
    await page.evaluate(() => window.__visualUpdatePlot!({ CategoryAxis: { title: 'Quarter' } }))
    const category = page.locator('.orbcharts-GridPlot-CategoryAxis text.axis-title')
    const rightGrid = page.locator('[class="orbcharts-GridPlot[1]-ValueAxis"] .grid-line[d]')
    await expect(category).toHaveAttribute('text-anchor', 'end')
    await page.evaluate(() => window.__visualShowValueAxis!(false, 0))
    await expect(rightGrid.first()).toBeAttached()
    await expect(category).toHaveAttribute('text-anchor', 'end')
    await page.evaluate(() => window.__visualShowValueAxis!(true, 0))
    await expect(rightGrid).toHaveCount(0)
    await expect(category).toHaveAttribute('text-anchor', 'end')
    await patch({ title: 'Annual revenue (USD thousands)', titlePosition: 'center' })
    await patch({ title: 'Growth (%)', titlePosition: 'center', titlePadding: 16 }, 1)
    const titles = page.locator('[class$="-ValueAxis"] text.axis-title')
    for (const [index, angle, padding] of [[0, -90, 8], [1, 90, 16]]) {
      const title = titles.nth(index)
      await expect(title).toHaveAttribute('transform', new RegExp('rotate\\(' + angle + '\\)'))
      await expect.poll(() => title.evaluate((node, index) => {
        const title = node.getBoundingClientRect()
        const labels = [...node.closest('[class$="-ValueAxis"]')!.querySelectorAll('.tick text')]
          .map(el => el.getBoundingClientRect())
        const gap = index ? title.left - Math.max(...labels.map(b => b.right))
          : Math.min(...labels.map(b => b.left)) - title.right
        return Math.floor(gap + 0.01)
      }, index)).toBe(padding)
    }
    await patch({ titleRotate: 0, tickTextVisible: false })
    await expect(titles.first()).toHaveAttribute('transform', /rotate\(0\)/)
    await expect(titles.last()).toHaveAttribute('transform', /rotate\(90\)/)
    await patch({ title: '' })
    await expect(titles).toHaveCount(1)
    await expect(titles).toHaveText('Growth (%)')
  })

  for (const [id, layer, position, angle] of [
    ['grid-stacked-bar', 'StackedValueAxis', 'center', -90],
    ['grid-horizontal-bar', 'CategoryAxis', 'auto', 0],
    ['grid-multiple-bar', 'ValueAxis', 'auto', -90]
  ] as const) {
    test(`${id} title uses the final height on the first visible frame ${renderer}`, async ({ page }) => {
      const selector = '.orbcharts-GridPlot-' + layer
      await page.addInitScript(selector => {
        const frames = new Set<string>()
        Reflect.set(window, '__axisTitleFrames', frames)
        function sample() {
          const axis = document.querySelector(selector)
          if (axis?.querySelector('.tick') && getComputedStyle(axis).visibility === 'visible') {
            const title = axis.querySelector('text.axis-title')
            frames.add(axis.getAttribute('transform') + '/' + title?.getAttribute('transform'))
          }
          requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
      }, selector)
      await page.goto(`/visual?case=${id}&axisTitles=${position}&legend=left&renderer=${renderer}`)
      await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
      const axis = page.locator(selector)
      const title = axis.locator('text.axis-title')
      await expect(title).toHaveAttribute('transform', new RegExp('rotate\\(' + angle + '\\)'))
      const frame = (await axis.getAttribute('transform')) + '/' + await title.getAttribute('transform')
      expect(await page.evaluate(() => [...Reflect.get(window, '__axisTitleFrames')])).toEqual([frame])
    })
  }
}

for (const [id, horizontal, vertical] of [
  ['ranked-bubble', 'CategoryAxis', 'RankAxis'],
  ['racing-bar', 'ValueAxis', 'SeriesLabel']
]) {
  test(id + ' keeps the vertical title away from the horizontal axis during placement changes', async ({ page }) => {
    await page.goto('/visual?case=' + id + '&renderer=canvas')
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    for (const placement of ['top', 'bottom', 'top']) {
      await page.evaluate(p => window.__visualUpdatePlot!(p), {
        [horizontal]: { placement, title: 'Period' }, [vertical]: { title: 'Series' }
      })
      await expect.poll(async () => {
        const period = await page.getByText('Period', { exact: true }).boundingBox()
        const series = await page.getByText('Series', { exact: true }).boundingBox()
        return period && series && Math.sign(series.y - period.y)
      }).toBe(placement === 'top' ? 1 : -1)
    }
  })
}

test('a top endpoint title and rotated ticks settle together and refit after resize', async ({ page }) => {
  await page.goto('/visual?case=ranked-bubble&renderer=svg')
  await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
  const chart = page.locator('[data-visual-chart]')
  await chart.evaluate(el => {
    el.style.width = '500px'
    el.style.height = '370px'
    window.__visualUpdatePlot!({
      styles: { viewportTransitionDuration: 0 }, CategoryAxis: { title: 'Month' }, RankAxis: { title: 'Destination rank' }
    })
    window.__visualSetData!(['Maple Valley', 'Festival City', 'Sakura Town'].flatMap((series, i) =>
      Array.from({ length: 12 }, (_, month) => ({
        category: '2025-' + String(month + 1).padStart(2, '0'), series, value: 3 - i
      }))))
  })
  const axis = chart.locator('.orbcharts-RankPlot-CategoryAxis')
  const title = axis.locator('text.axis-title')
  const tick = axis.locator('.tick text').first()
  await expect(title).toBeVisible()
  // The title no longer shortens the axis. All twelve dates now fit at 45°.
  await expect(tick).toHaveAttribute('style', /rotate\(-45deg\)/)
  await expect.poll(() => axis.evaluate(group => {
    const ticks = [...group.querySelectorAll('.tick text')].map(t => t.getBoundingClientRect().top)
    return Math.min(...ticks) - group.querySelector('.axis-title')!.getBoundingClientRect().bottom
  })).toBeGreaterThanOrEqual(7.99)
  await expect.poll(() => title.evaluate(node => node.getBoundingClientRect().right <=
    node.closest('svg')!.getBoundingClientRect().right + 1)).toBe(true)
  const states = await axis.evaluate(async group => {
    const frames = new Set<string>()
    for (let i = 0; i < 60; i++) {
      await new Promise(requestAnimationFrame)
      if (i >= 20) frames.add(group.querySelector('.axis-title')!.getAttribute('transform')!)
    }
    return [...frames]
  })
  expect(states).toHaveLength(1)
  await chart.evaluate(el => { el.style.width = '1250px' })
  await expect(tick).not.toHaveAttribute('style', /rotate\(-[0-9]+deg\)/)
})
