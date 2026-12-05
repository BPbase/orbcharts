import type { Encoding, SizeConfig } from '../types'

// export const DEFAULT_CHART_WIDTH = 800

// export const DEFAULT_CHART_HEIGHT = 500

export const DEFAULT_SIZE_CONFIG: SizeConfig = {
  width: 'auto',
  height: 'auto',
  resizeDebounce: 50
}

export const DEFAULT_DATA_ENCODING: Encoding = {
  dataset: {
    from: 'dataset',
    sort: 'original',
    ignore: false
  },
  series: {
    from: 'series',
    sort: 'original',
    ignore: false
  },
  category: {
    from: 'category',
    sort: 'original',
    ignore: false,
    type: 'text'
  },
  value: {
    from: 'value',
    sort: 'original',
    aggregate: 'none',
    fold: 'none'
  },
  multivariate: [
    { from: 'x', name: 'x' },
    { from: 'y', name: 'y' },
    { from: 'z', name: 'z' },
  ],
  color: {
    by: 'series',
    scale: 'sequential',
    domain: 'auto',
    midpoint: 0,
    dimension: 'auto',
    assign: 'auto'
  }
}
