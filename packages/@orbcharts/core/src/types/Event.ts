import type { ModelType } from './ModelData'
import type { RenderDatumBase } from './RenderData'

export type EventType = 'click'
  | 'mouseover'
  | 'mousemove'
  | 'mouseout'
  | 'dragstart'
  | 'drag'
  | 'dragend'
  // | 'resize'
  | 'zoom'
  | 'transitionMove'
  | 'transitionEnd'

export interface EventData<T extends ModelType = ModelType, ExtendTypes extends Record<string, any> = {}> {
  eventName: EventType
  pluginName: string
  /** Dataset of the emitting plot, when provided by the plot factory. */
  datasetIndex?: number
  layerName: string
  target: RenderDatumBase<T, ExtendTypes> | null
  data?: any
  tween?: number
  event?: Event
}