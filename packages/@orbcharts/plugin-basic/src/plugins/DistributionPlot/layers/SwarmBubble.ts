import { validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import { DEFAULT_SWARM_BUBBLE_PARAMS } from '../defaults'
import { resolveSwarmRadii, swarmDistributionLayer } from '../swarmGraphic'

/** 數值軸泡泡圖（#73）：依數值對齊 X 軸並以力導向碰撞避讓，泡泡大小可依維度縮放。 */
export const SwarmBubble = swarmDistributionLayer(
  {
    name: 'SwarmBubble',
    defaultParams: DEFAULT_SWARM_BUBBLE_PARAMS,
    initShow: false,
    layerIndex: LAYER_INDEX_OF_GRAPHIC,
    validator: p => validateObject(p, {
      radiusRange: {
        toBe: '[minRadius, maxRadius] (positive numbers)',
        test: v =>
          Array.isArray(v) &&
          v.length === 2 &&
          typeof v[0] === 'number' && Number.isFinite(v[0]) && v[0] > 0 &&
          typeof v[1] === 'number' && Number.isFinite(v[1]) && v[1] > 0
      },
      sizeDimension: {
        toBe: '"auto" | "none" | string | number',
        test: v =>
          v === 'auto' ||
          v === 'none' ||
          typeof v === 'string' ||
          (typeof v === 'number' && Number.isInteger(v) && v >= 0)
      },
      collisionSpacing: {
        toBe: 'non-negative number',
        test: v => typeof v === 'number' && Number.isFinite(v) && v >= 0
      }
    })
  },
  {
    getRadii: (data, params) => {
      const allSamples = data.groups.flatMap(g => g.samples)
      return resolveSwarmRadii(allSamples, params.radiusRange, params.sizeDimension)
    },
    getSpacing: params => params.collisionSpacing
  }
)
