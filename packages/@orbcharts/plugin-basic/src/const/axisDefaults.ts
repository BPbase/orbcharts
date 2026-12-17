import type { CartesianAxisStyle, NumericAxisStyle } from '../types/AxisParams'

export const DEFAULT_TICK_SIZE = 6

export const CARTESIAN_AXIS_STYLE: CartesianAxisStyle = {
  axisLineVisible: false,
  axisLineColorType: 'secondary',
  tickVisible: 'auto',
  tickSize: DEFAULT_TICK_SIZE,
  tickColorType: 'secondary',
  tickDashArray: 'none',
  tickPadding: 20,
  tickTextVisible: true,
  tickTextColorType: 'primary',
  gridLineVisible: 'auto',
  gridLineColorType: 'secondary',
  gridLineDashArray: 'none'
}

export const NUMERIC_AXIS_STYLE: NumericAxisStyle = {
  ...CARTESIAN_AXIS_STYLE, zeroLineVisible: true, zeroLineColorType: 'primary'
}
