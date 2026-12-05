import type { Container, ReversibleCategoryAxis, ValueAxis, XYAxis } from '../types/PluginParams'

export const DEFAULT_VALUE_AXIS: ValueAxis = {
  // position: 'left',
  scaleDomain: ['auto', 'auto'],
  scaleRange: [0, 0.9],
}

export const DEFAULT_CATEGORY_AXIS: ReversibleCategoryAxis = {
  // position: 'bottom',
  reverse: false,
  scaleDomain: [0, 'max'],
  scalePadding: 0.5,
}

export const DEFAULT_X_Y_AXIS: XYAxis = {
  scaleDomain: ['auto', 'auto'],
  scaleRange: [0, 0.9],
  // valueIndex: 0
}

export const DEFAULT_CONTAINER: Container = {
  columnAmount: 1,
  rowAmount: 1,
  columnGap: 'auto',
  rowGap: 'auto'
}

export const DEFAULT_CATEGORY_AXIS_STYLE = {
  label: '',
  // labelAnchor: 'start',
  labelOffset: [0, 0] as [number, number],
  labelColorType: 'primary',
  axisLineVisible: true,
  axisLineColorType: 'primary',
  ticks: 'all',
  tickFormat: 'auto',
  tickLineVisible: true,
  tickPadding: 20,
  tickFullLine: false,
  tickFullLineDasharray: 'none',
  tickColorType: 'secondary',
  tickTextRotate: 'auto',
  tickTextColorType: 'primary',
} as const
