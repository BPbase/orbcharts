import { validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import { isDimensionsParam } from '../../../utils/dimensions'
import { DEFAULT_TIMELINE_TIME_BUBBLE_PARAMS } from '../defaults'
import { timelineLayer } from '../graphics'
import { timeBubbleMarks } from '../timeBubbles'

/** 依連續時間固定水平位置，沿著類別列的垂直方向避開相鄰事件。 */
export const TimeBubble = timelineLayer({
  name: 'TimeBubble',
  defaultParams: DEFAULT_TIMELINE_TIME_BUBBLE_PARAMS,
  initShow: false,
  layerIndex: LAYER_INDEX_OF_GRAPHIC,
  validator: p => validateObject(p, {
    bubbleDimensions: { toBe: 'auto | [name or index, name or index]', test: v => isDimensionsParam(v, 2) },
    radiusRange: { toBe: '[positive minimum, positive maximum]', test: v => Array.isArray(v) && v.length === 2
      && v.every(n => Number.isFinite(n) && n > 0) && v[0] <= v[1] },
    collisionSpacing: { toBe: 'non-negative number', test: v => Number.isFinite(v) && v >= 0 }
  })
}, true, p => ({ bubble: p }), timeBubbleMarks)
