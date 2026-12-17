import type { ValidatorRule } from '@orbcharts/core'
import type { CartesianAxisStyle, AxisZeroLineParams, LegacyAxisParams } from '../../types/AxisParams'

const visibility = {
  toBe: 'boolean | "auto"',
  test: (value: unknown) => typeof value === 'boolean' || value === 'auto'
}

export const axisStyleRules: ValidatorRule<CartesianAxisStyle> = {
  axisLineVisible: { toBeTypes: ['boolean'] },
  axisLineColorType: { toBeOption: 'ColorType' },
  tickVisible: visibility,
  tickSize: { toBe: 'non-negative number', test: n => Number.isFinite(n) && n >= 0 },
  tickColorType: { toBeOption: 'ColorType' },
  tickDashArray: { toBeTypes: ['string'] },
  tickPadding: { toBe: 'finite number', test: Number.isFinite },
  tickTextVisible: { toBeTypes: ['boolean'] },
  tickTextColorType: { toBeOption: 'ColorType' },
  gridLineVisible: visibility,
  gridLineColorType: { toBeOption: 'ColorType' },
  gridLineDashArray: { toBeTypes: ['string'] }
}

export const zeroLineRules: ValidatorRule<AxisZeroLineParams> = {
  zeroLineVisible: { toBeTypes: ['boolean'] },
  zeroLineColorType: { toBeOption: 'ColorType' }
}

export const legacyAxisRules: ValidatorRule<LegacyAxisParams> = {
  tickLineVisible: { toBeTypes: ['boolean'] },
  tickFullLine: { toBeTypes: ['boolean'] },
  tickLineDashArray: { toBeTypes: ['string'] }
}
