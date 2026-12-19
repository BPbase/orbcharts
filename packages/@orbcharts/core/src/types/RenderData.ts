import type {
  ModelType,
  ModelDatum,
  ModelDatumGraphEdge
} from './index'

/** 模型資料加上 Plugin 計算的繪圖欄位。 */
export type RenderDatum<
  T extends ModelType,
  ExtraFields extends Record<string, any> = {}
> = ModelDatum<T> & ExtraFields

export type RenderDatumGraphEdge<ExtraFields extends Record<string, any> = {}> = ModelDatumGraphEdge & ExtraFields

/** @deprecated 請改用 RenderDatum。 */
export type RenderDatumBase<T extends ModelType, ExtraFields extends Record<string, any> = {}> = RenderDatum<T, ExtraFields>
