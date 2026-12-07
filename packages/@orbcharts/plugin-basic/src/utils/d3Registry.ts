import * as d3 from 'd3'

// 依參數名稱取得 d3 的緩動與曲線函式。
// 以明確的對照表取代 (d3 as any)[name] 的動態存取：動態存取會讓使用者的 bundler 無法裁減 d3，整包都會被打包。

export const D3_EASES: Record<string, (t: number) => number> = {
  easeBack: d3.easeBack,
  easeBackIn: d3.easeBackIn,
  easeBackInOut: d3.easeBackInOut,
  easeBackOut: d3.easeBackOut,
  easeBounce: d3.easeBounce,
  easeBounceIn: d3.easeBounceIn,
  easeBounceInOut: d3.easeBounceInOut,
  easeBounceOut: d3.easeBounceOut,
  easeCircle: d3.easeCircle,
  easeCircleIn: d3.easeCircleIn,
  easeCircleInOut: d3.easeCircleInOut,
  easeCircleOut: d3.easeCircleOut,
  easeCubic: d3.easeCubic,
  easeCubicIn: d3.easeCubicIn,
  easeCubicInOut: d3.easeCubicInOut,
  easeCubicOut: d3.easeCubicOut,
  easeElastic: d3.easeElastic,
  easeElasticIn: d3.easeElasticIn,
  easeElasticInOut: d3.easeElasticInOut,
  easeElasticOut: d3.easeElasticOut,
  easeExp: d3.easeExp,
  easeExpIn: d3.easeExpIn,
  easeExpInOut: d3.easeExpInOut,
  easeExpOut: d3.easeExpOut,
  easeLinear: d3.easeLinear,
  easePoly: d3.easePoly,
  easePolyIn: d3.easePolyIn,
  easePolyInOut: d3.easePolyInOut,
  easePolyOut: d3.easePolyOut,
  easeQuad: d3.easeQuad,
  easeQuadIn: d3.easeQuadIn,
  easeQuadInOut: d3.easeQuadInOut,
  easeQuadOut: d3.easeQuadOut,
  easeSin: d3.easeSin,
  easeSinIn: d3.easeSinIn,
  easeSinInOut: d3.easeSinInOut,
  easeSinOut: d3.easeSinOut
}

export type LineCurve =
  | 'curveBasis'
  | 'curveBasisClosed'
  | 'curveBasisOpen'
  | 'curveBumpX'
  | 'curveBumpY'
  | 'curveBundle'
  | 'curveCardinal'
  | 'curveCardinalClosed'
  | 'curveCardinalOpen'
  | 'curveCatmullRom'
  | 'curveCatmullRomClosed'
  | 'curveCatmullRomOpen'
  | 'curveLinear'
  | 'curveLinearClosed'
  | 'curveMonotoneX'
  | 'curveMonotoneY'
  | 'curveNatural'
  | 'curveStep'
  | 'curveStepAfter'
  | 'curveStepBefore'

export type AreaCurve = Exclude<LineCurve, 'curveBundle'>

export const D3_CURVES = {
  curveBasis: d3.curveBasis,
  curveBasisClosed: d3.curveBasisClosed,
  curveBasisOpen: d3.curveBasisOpen,
  curveBumpX: d3.curveBumpX,
  curveBumpY: d3.curveBumpY,
  curveBundle: d3.curveBundle,
  curveCardinal: d3.curveCardinal,
  curveCardinalClosed: d3.curveCardinalClosed,
  curveCardinalOpen: d3.curveCardinalOpen,
  curveCatmullRom: d3.curveCatmullRom,
  curveCatmullRomClosed: d3.curveCatmullRomClosed,
  curveCatmullRomOpen: d3.curveCatmullRomOpen,
  curveLinear: d3.curveLinear,
  curveLinearClosed: d3.curveLinearClosed,
  curveMonotoneX: d3.curveMonotoneX,
  curveMonotoneY: d3.curveMonotoneY,
  curveNatural: d3.curveNatural,
  curveStep: d3.curveStep,
  curveStepAfter: d3.curveStepAfter,
  curveStepBefore: d3.curveStepBefore
} satisfies Record<LineCurve, d3.CurveFactory | d3.CurveFactoryLineOnly>

export function isLineCurve(name: unknown): name is LineCurve {
  return typeof name === 'string' && Object.prototype.hasOwnProperty.call(D3_CURVES, name)
}

export function isAreaCurve(name: unknown): name is AreaCurve {
  return isLineCurve(name) && name !== 'curveBundle'
}

// 找不到時使用 d3 的預設值（同 d3.transition 的 easeCubicInOut 別名 easeCubic）
export function getD3Ease (name: string): (t: number) => number {
  return D3_EASES[name] ?? d3.easeCubic
}

// 找不到時使用直線
export function getD3Curve (name: AreaCurve): d3.CurveFactory
export function getD3Curve (name: LineCurve): d3.CurveFactoryLineOnly
export function getD3Curve (name: LineCurve) {
  return D3_CURVES[name] ?? d3.curveLinear
}
