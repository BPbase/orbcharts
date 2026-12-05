import { describe, expect, it } from 'vitest'
import { DEFAULT_TOOLTIP_TOOLTIP_PARAMS } from '../plugins/Tooltip/defaults'

import { summaryDatum } from '../plugins/DistributionPlot/graphics'

const render = DEFAULT_TOOLTIP_TOOLTIP_PARAMS.renderFn
const context: Parameters<typeof render>[1] = {
  styles: {
    backgroundColor: '#fff', backgroundOpacity: 1, strokeColor: '#000', offset: [0, 0],
    padding: 10, textColor: '#000', textSize: 12, textSizePx: 12
  },
  utils: {
    formatCategory: datum => datum.category ?? '', formatNumber: String, formatDate: String,
    toCurrency: String, measureTextWidth: text => text.length * 6
  },
  seriesData: [], categoryData: []
}
const target = {
  id: 'sample', index: 0, seriesIndex: 0, categoryIndex: 0, category: '',
  series: 'North', name: 'January', data: {}, value: 7, color: '#123'
}
const event = { pluginName: 'test', layerName: 'test', eventName: 'mouseover' as const }

describe('default tooltip rows', () => {
  it('shows the series and datum names on separate rows', () => {
    const svg = render({ ...event, target: { ...target, modelType: 'series' } }, context)
    expect(svg).toContain('>North</tspan>')
    expect(svg).toContain('>January</tspan>')
  })

  it('shows the hovered grid value at the top when its category is empty', () => {
    const svg = render({ ...event, target: { ...target, modelType: 'grid' } }, context)
    expect(svg).toContain('translate(0, 0)')
    expect(svg).toContain('>7</tspan>')
  })
})

it.each([['zh-TW', '中位數'], ['und', 'Median'], ['fr-FR', 'Median']])(
  'keeps automatic labels alongside a custom count in %s', (locale, median) => {
    const datum = { ...target, modelType: 'multivariate' as const, multivariate: [] }
    const result = summaryDatum(datum, 'A', { countLabel: 'Samples' }, locale, { Count: 3, Median: 7 })
    expect(result.multivariate).toEqual([
      { index: 0, name: 'Samples', value: 3 }, { index: 1, name: median, value: 7 }
    ])
  }
)
