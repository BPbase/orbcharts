import type { ModelType, RenderDatumGraphEdge } from '@orbcharts/core'
import type {
  ModelDatumBase,
  ModelDatumSeries,
  ModelDatumGrid,
  ModelDatumMultivariate,
  ModelDatumGraphNode,
  ModelDatumGraphEdge,
  ModelDatumTree,
  RenderDatumBase,
} from '@orbcharts/core'


export interface ComputedDatumSeries extends RenderDatumBase<'series'> {
  visible: boolean
  seq: number
}

export interface ComputedDatumGrid extends RenderDatumBase<'grid'> {
  panelBy?: 'series' | 'category'
  visible: boolean
}

export interface ComputedDatumMultivariate extends RenderDatumBase<'multivariate'> {
  panelBy?: 'series' | 'category'
  visible: boolean
}

export interface ComputedDatumGraphNode extends RenderDatumBase<'graph'> {
  visible: boolean
}

export interface ComputedDatumGraphEdge extends RenderDatumGraphEdge {
  visible: boolean
}

export interface ComputedDatumTree extends RenderDatumBase<'tree'> {
  visible: boolean
  children: ComputedDatumTree[]
}

export type ComputedDatum<T extends ModelType> = T extends 'series' ? ComputedDatumSeries
  : T extends 'grid' ? ComputedDatumGrid
  : T extends 'multivariate' ? ComputedDatumMultivariate
  : T extends 'graph' ? ComputedDatumGraphNode
  : T extends 'tree' ? ComputedDatumTree
  : unknown

export type ComputedData<T extends ModelType> = T extends 'series' ? ComputedDatumSeries[]
  : T extends 'grid' ? ComputedDatumGrid[][]
  : T extends 'multivariate' ? ComputedDatumMultivariate[][]
  : T extends 'graph' ? {
      nodes: ComputedDatumGraphNode[]
      edges: ComputedDatumGraphEdge[]
    }
  : T extends 'tree' ? ComputedDatumTree
  : unknown