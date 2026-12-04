import { validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import { DEFAULT_BEESWARM_PARAMS } from '../defaults'
import { swarmDistributionLayer } from '../swarmGraphic'

/** 蜂群圖（#74）：與 SwarmBubble 共用力導向引擎，使用固定半徑呈現每個樣本。 */
export const Beeswarm = swarmDistributionLayer(
  {
    name: 'Beeswarm',
    defaultParams: DEFAULT_BEESWARM_PARAMS,
    initShow: false,
    layerIndex: LAYER_INDEX_OF_GRAPHIC,
    validator: p => validateObject(p, {
      radius: {
        toBe: 'positive number',
        test: v => typeof v === 'number' && Number.isFinite(v) && v > 0
      },
      collisionSpacing: {
        toBe: 'non-negative number',
        test: v => typeof v === 'number' && Number.isFinite(v) && v >= 0
      }
    })
  },
  {
    getRadii: (data, params) => {
      const map = new Map<string, number>()
      for (const g of data.groups) {
        for (const s of g.samples) {
          map.set(s.datum.id, params.radius)
        }
      }
      return map
    },
    getSpacing: params => params.collisionSpacing
  }
)
