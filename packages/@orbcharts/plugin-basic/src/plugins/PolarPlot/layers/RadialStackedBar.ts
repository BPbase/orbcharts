import { combineLatest, map } from 'rxjs'
import { defineLayer, validateObject } from '@orbcharts/core'
import type { LayerSetupProps } from '@orbcharts/core'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import { DEFAULT_POLAR_RADIAL_STACKED_BAR_PARAMS } from '../defaults'
import { setupPolarArcLayer } from '../polarArcGraphic'
import { computeRadialStackedBarLayout } from '../polarLayout'
import type {
  PolarPlotExtendContext,
  PolarPlotPluginParams,
  PolarPlotRadialStackedBarParams
} from '../types'

const layerName = 'RadialStackedBar'

function setupRadialStackedBar (
  props: LayerSetupProps<'svg' | 'canvas', PolarPlotExtendContext, PolarPlotPluginParams, PolarPlotRadialStackedBarParams>
): () => void {
  const items$ = combineLatest({
    visibleData: props.context.visibleComputedData$,
    stackLayout: props.context.stackLayout$,
    categoryLabels: props.context.categoryLabels$,
    domain: props.context.stackedValueDomain$,
    geometry: props.context.polarGeometry$,
    layerParams: props.layerParams$
  }).pipe(
    map(({ visibleData, stackLayout, categoryLabels, domain, geometry, layerParams }) =>
      computeRadialStackedBarLayout(
        visibleData,
        stackLayout,
        categoryLabels.length,
        domain,
        geometry,
        {
          padAngle: layerParams.padAngle,
          barPadding: layerParams.barPadding
        }
      )
    )
  )

  return setupPolarArcLayer(props, layerName, items$)
}

export const RadialStackedBar = defineLayer<
  PolarPlotExtendContext,
  PolarPlotPluginParams,
  PolarPlotRadialStackedBarParams
>({
  name: layerName,
  defaultParams: DEFAULT_POLAR_RADIAL_STACKED_BAR_PARAMS,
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
    svg: setupRadialStackedBar,
    canvas: setupRadialStackedBar
  }
})
