import { getExplicitLayerParams } from '@orbcharts/core'
import type {
  CartesianAxisStyle, LegacyAxisParams, NumericAxisStyle, ResolvedAxisStyle, ResolvedNumericAxisStyle
} from '../../types/AxisParams'

type AxisMode = 'bins' | 'discrete' | 'time' | 'primary' | 'secondary'

export function resolveVisibility({ tickVisible, gridLineVisible }: CartesianAxisStyle, mode: AxisMode) {
  return {
    tickVisible: tickVisible === 'auto' ? mode === 'secondary' || mode === 'bins' : tickVisible,
    gridLineVisible: gridLineVisible === 'auto' ? mode === 'primary' || mode === 'time' : gridLineVisible
  }
}

type ExplicitAxisStyle = Partial<NumericAxisStyle & LegacyAxisParams>

export function resolveAxisStyle(params: NumericAxisStyle & LegacyAxisParams, mode: AxisMode, explicit?: ExplicitAxisStyle): ResolvedNumericAxisStyle
export function resolveAxisStyle(params: CartesianAxisStyle & LegacyAxisParams, mode: AxisMode, explicit?: ExplicitAxisStyle): ResolvedAxisStyle
export function resolveAxisStyle(params: CartesianAxisStyle & LegacyAxisParams, mode: AxisMode,
  explicit: ExplicitAxisStyle = getExplicitLayerParams(params)): ResolvedAxisStyle {
  const style = { ...params, ...resolveVisibility(params, mode) }

  // Provenance is only needed to translate deprecated settings. An explicit
  // 'auto' wins over its legacy counterpart just like true and false do.
  const full = explicit.tickFullLine ?? ('zeroLineVisible' in params)
  if (explicit.tickLineVisible !== undefined || explicit.tickFullLine !== undefined) {
    const visible = explicit.tickLineVisible ?? true
    if (explicit.tickVisible === undefined) style.tickVisible = visible && !full
    if (explicit.gridLineVisible === undefined) style.gridLineVisible = visible && full
    if ('zeroLineVisible' in style && !('zeroLineVisible' in explicit)) style.zeroLineVisible = false
  }
  if (full && explicit.tickColorType !== undefined && explicit.gridLineColorType === undefined) {
    style.gridLineColorType = explicit.tickColorType
  }
  if (explicit.tickLineDashArray !== undefined) {
    if (full && explicit.gridLineDashArray === undefined) style.gridLineDashArray = explicit.tickLineDashArray
    if (!full && explicit.tickDashArray === undefined) style.tickDashArray = explicit.tickLineDashArray
  }
  return style
}
