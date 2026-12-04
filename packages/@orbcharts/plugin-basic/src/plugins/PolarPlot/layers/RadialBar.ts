import { combineLatest, map } from 'rxjs'
import { defineLayer, validateObject } from '@orbcharts/core'
import type { LayerSetupProps } from '@orbcharts/core'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import { DEFAULT_POLAR_RADIAL_BAR_PARAMS } from '../defaults'
import { setupPolarArcLayer } from '../polarArcGraphic'
import { computeRadialBarLayout } from '../polarLayout'
import type {
  PolarPlotExtendContext,
  PolarPlotPluginParams,
  PolarPlotRadialBarParams
} from '../types'

const layerName = 'RadialBar'

function setupRadialBar (
  props: LayerSetupProps<'svg' | 'canvas', PolarPlotExtendContext, PolarPlotPluginParams, PolarPlotRadialBarParams>
): () => void {
  const items$ = combineLatest({
    visibleData: props.context.visibleComputedData$,
    categoryLabels: props.context.categoryLabels$,
    domain: props.context.unstackedValueDomain$,
    geometry: props.context.polarGeometry$,
    layerParams: props.layerParams$
  }).pipe(
    map(({ visibleData, categoryLabels, domain, geometry, layerParams }) =>
      computeRadialBarLayout(visibleData, categoryLabels.length, domain, geometry, {
        padAngle: layerParams.padAngle,
        barPadding: layerParams.barPadding
      })
    )
  )

  return setupPolarArcLayer(props, layerName, items$)
}

export const RadialBar = defineLayer<
  PolarPlotExtendContext,
  PolarPlotPluginParams,
  PolarPlotRadialBarParams
>({
  name: layerName,
  defaultParams: DEFAULT_POLAR_RADIAL_BAR_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC,
  initShow: false,
  validator: (params) => {
    return validateObject(params, {
      padAngle: {
        toBe: 'non-negative number',
        test: v => typeof v === 'number' && Number.isFinite(v) && v >= 0
      },
      barPadding: {
        toBe: 'non-negative number',
        test: v => typeof v === 'number' && Number.isFinite(v) && v >= 0
      },
      cornerRadius: {
        toBe: 'non-negative number',
        test: v => typeof v === 'number' && Number.isFinite(v) && v >= 0
      },
      strokeColorType: { toBeTypes: ['string'] },
      strokeWidth: {
        toBe: 'non-negative number',
        test: v => typeof v === 'number' && Number.isFinite(v) && v >= 0
      }
    })
  },
  setup: {
    svg: setupRadialBar,
    canvas: setupRadialBar
  }
})
